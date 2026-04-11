import { useState, useEffect } from "react";
import { Star, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface Review {
  id: string;
  business_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name?: string;
}

interface BusinessReviewsProps {
  businessId: string;
  businessName: string;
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

const BusinessReviews = ({ businessId, businessName }: BusinessReviewsProps) => {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchReviews = async () => {
    const { data } = await supabase
      .from("reviews")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });

    if (data) {
      // Fetch reviewer names
      const userIds = [...new Set(data.map((r: any) => r.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, name")
        .in("user_id", userIds);

      const enriched = data.map((r: any) => ({
        ...r,
        reviewer_name: profiles?.find((p) => p.user_id === r.user_id)?.name || "Anonymous",
      }));
      setReviews(enriched);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchReviews();
  }, [businessId]);

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const existingReview = reviews.find((r) => r.user_id === user?.id);

  const handleSubmit = async () => {
    if (!user || rating === 0) {
      toast.error("Please select a rating");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("reviews").insert({
      business_id: businessId,
      user_id: user.id,
      rating,
      comment: comment.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      if (error.code === "23505") toast.error("You've already reviewed this business");
      else toast.error(error.message);
    } else {
      toast.success("Review submitted!");
      setRating(0);
      setComment("");
      fetchReviews();
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading text-lg font-bold text-foreground">
          Reviews for {businessName}
        </h3>
        <div className="flex items-center gap-2">
          <StarRating rating={Math.round(avgRating)} />
          <span className="text-sm font-semibold text-foreground">
            {avgRating.toFixed(1)}
          </span>
          <span className="text-xs text-muted-foreground">({reviews.length})</span>
        </div>
      </div>

      {/* Submit review */}
      {user && !existingReview && (
        <div className="rounded-lg border border-border bg-secondary p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Leave a review</p>
          <StarRating rating={rating} onRate={setRating} interactive size="md" />
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience..."
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none resize-none"
            rows={2}
          />
          <button
            onClick={handleSubmit}
            disabled={submitting || rating === 0}
            className="flex items-center gap-1.5 rounded-lg bg-gradient-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3 w-3" />
            {submitting ? "Submitting..." : "Submit Review"}
          </button>
        </div>
      )}

      {/* Reviews list */}
      {loading ? (
        <div className="flex justify-center py-4">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          No reviews yet. Be the first to leave feedback!
        </p>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto">
          {reviews.map((review) => (
            <div
              key={review.id}
              className="rounded-lg border border-border bg-secondary p-3 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">
                  {review.reviewer_name}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(review.created_at).toLocaleDateString()}
                </span>
              </div>
              <StarRating rating={review.rating} />
              {review.comment && (
                <p className="text-xs text-muted-foreground">{review.comment}</p>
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
