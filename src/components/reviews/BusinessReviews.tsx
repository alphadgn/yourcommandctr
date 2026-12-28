import { useState, useEffect } from "react";
import { Star, Send, MessageSquare, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { ReportBlockMenu } from "@/components/safety/ReportBlockMenu";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";
import { withoutBlocked } from "@/lib/blocks";

interface Review {
  id: string;
  business_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name?: string;
  response?: { id: string; response: string; responder_id: string; created_at: string } | null;
}

interface BusinessReviewsProps {
  businessId: string;
  businessName: string;
  isAdmin?: boolean;
}

const StarRating = ({
  rating,
  onRate,
  interactive = false,
  size = "sm",
}: {
  rating: number;
  onRate?: (r: number) => void;
  interactive?: boolean;
  size?: "sm" | "md";
}) => {
  const [hover, setHover] = useState(0);
  const px = size === "md" ? "h-6 w-6" : "h-4 w-4";

  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!interactive}
          onClick={() => onRate?.(star)}
          onMouseEnter={() => interactive && setHover(star)}
          onMouseLeave={() => interactive && setHover(0)}
          className={`${interactive ? "cursor-pointer" : "cursor-default"} transition-colors`}
        >
          <Star
            className={`${px} ${
              star <= (hover || rating)
                ? "fill-accent text-accent"
                : "text-muted-foreground/30"
            }`}
          />
        </button>
      ))}
    </div>
  );
};

const BusinessReviews = ({ businessId, businessName, isAdmin = false }: BusinessReviewsProps) => {
  const { user, role } = useAuth();
  const isAdminUser = isAdmin || role === "admin";
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const { blocked } = useBlockedUsers();

  const fetchReviews = async () => {
    const { data } = await supabase
      .from("reviews")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });

    if (data) {
      const userIds = [...new Set(data.map((r: any) => r.user_id))];
      const [profilesRes, responsesRes] = await Promise.all([
        supabase.from("profiles").select("user_id, name").in("user_id", userIds),
        supabase.from("review_responses").select("*").in("review_id", data.map((r: any) => r.id)),
      ]);

      const enriched = data.map((r: any) => ({
        ...r,
        reviewer_name: profilesRes.data?.find((p) => p.user_id === r.user_id)?.name || "Anonymous",
        response: responsesRes.data?.find((resp: any) => resp.review_id === r.id) || null,
      }));
      setReviews(enriched);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchReviews();
    // Check if current user owns this business
    if (user) {
      supabase.from("businesses").select("id").eq("id", businessId).eq("owner_id", user.id).limit(1)
        .then(({ data }) => setIsOwner((data && data.length > 0) || false));
    }
  }, [businessId, user]);

  const avgRating = reviews.length > 0
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : 0;

  const existingReview = reviews.find((r) => r.user_id === user?.id);
  // The rating stays the same for everyone; only the blocked member's posts are hidden.
  const shownReviews = withoutBlocked(reviews, (r) => r.user_id, blocked);

  const handleSubmit = async () => {
    if (!user || rating === 0) { toast.error("Please select a rating"); return; }
    setSubmitting(true);
    const { error } = await supabase.from("reviews").insert({
      business_id: businessId, user_id: user.id, rating, comment: comment.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      if (error.code === "23505") toast.error("You've already reviewed this business");
      else toast.error(error.message);
    } else {
      toast.success("Review submitted!");
      setRating(0); setComment(""); fetchReviews();
    }
  };

  const handleReply = async (reviewId: string) => {
    if (!user || !replyText.trim()) return;
    const { error } = await supabase.from("review_responses").insert({
      review_id: reviewId, responder_id: user.id, response: replyText.trim(),
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Response posted!");
    setReplyingTo(null); setReplyText(""); fetchReviews();
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm("Delete this review?")) return;
    const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
    if (error) { toast.error(error.message); return; }
    toast.success("Review deleted"); fetchReviews();
  };

  const handleDeleteResponse = async (responseId: string) => {
    if (!confirm("Delete this response?")) return;
    const { error } = await supabase.from("review_responses").delete().eq("id", responseId);
    if (error) { toast.error(error.message); return; }
    toast.success("Response deleted"); fetchReviews();
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading text-lg font-bold text-foreground">
          Reviews for {businessName}
        </h3>
        <div className="flex items-center gap-2">
          <StarRating rating={Math.round(avgRating)} />
          <span className="text-sm font-semibold text-foreground">{avgRating.toFixed(1)}</span>
          <span className="text-xs text-muted-foreground">({reviews.length})</span>
        </div>
      </div>

      {/* Submit review */}
      {user && !existingReview && (
        <div className="rounded-lg border border-border bg-secondary p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Leave a review</p>
          <StarRating rating={rating} onRate={setRating} interactive size="md" />
          <textarea
            value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience..."
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden resize-none"
            rows={2}
          />
          <button onClick={handleSubmit} disabled={submitting || rating === 0}
            className="flex items-center gap-1.5 rounded-lg bg-gradient-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            <Send className="h-3 w-3" /> {submitting ? "Submitting..." : "Submit Review"}
          </button>
        </div>
      )}

      {/* Reviews list */}
      {loading ? (
        <div className="flex justify-center py-4">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">No reviews yet. Be the first to leave feedback!</p>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto">
          {shownReviews.map((review) => (
            <div key={review.id} className="rounded-lg border border-border bg-secondary p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">{review.reviewer_name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(review.created_at).toLocaleDateString()}
                  </span>
                  {isAdminUser && (
                    <button onClick={() => handleDeleteReview(review.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                  <ReportBlockMenu targetType="review" targetId={review.id} authorId={review.user_id} authorName={review.reviewer_name || "this member"} />
                </div>
              </div>
              <StarRating rating={review.rating} />
              {review.comment && <p className="text-xs text-muted-foreground">{review.comment}</p>}

              {/* Business response */}
              {review.response && !blocked.has(review.response.responder_id) && (
                <div className="ml-4 mt-2 rounded-lg border border-primary/20 bg-primary/5 p-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-primary">Business Response</span>
                    {isAdminUser && (
                      <button onClick={() => handleDeleteResponse(review.response!.id)} className="text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    <ReportBlockMenu targetType="review_response" targetId={review.response.id} authorId={review.response.responder_id} authorName="this business" />
                  </div>
                  <p className="text-xs text-foreground">{review.response.response}</p>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(review.response.created_at).toLocaleDateString()}
                  </span>
                </div>
              )}

              {/* Reply button for business owner */}
              {(isOwner || isAdminUser) && !review.response && (
                <>
                  {replyingTo === review.id ? (
                    <div className="ml-4 space-y-1">
                      <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write your response..." rows={2}
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden resize-none" />
                      <div className="flex gap-1">
                        <button onClick={() => handleReply(review.id)} disabled={!replyText.trim()}
                          className="flex items-center gap-1 rounded-lg bg-gradient-primary px-3 py-1 text-[10px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                          <Send className="h-2.5 w-2.5" /> Reply
                        </button>
                        <button onClick={() => { setReplyingTo(null); setReplyText(""); }}
                          className="rounded-lg px-3 py-1 text-[10px] text-muted-foreground hover:text-foreground">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => setReplyingTo(review.id)}
                      className="flex items-center gap-1 text-[10px] text-primary hover:underline ml-4">
                      <MessageSquare className="h-3 w-3" /> Respond
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export { StarRating };
export default BusinessReviews;
