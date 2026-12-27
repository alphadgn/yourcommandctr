import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { formatListingAddress, mapPosition, parseCoordinates, verifiedPosition } from "@/lib/mapPins";

type Props = {
  business: Tables<"businesses"> | null;
  onClose: () => void;
  onSaved: (business: Tables<"businesses">) => void;
};

const addressFields = [
  { key: "street_address", label: "Street address" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "zip_code", label: "ZIP code" },
] as const;

/** Administrator correction of one listing's address and map point. */
const BusinessLocationDialog = ({ business, onClose, onSaved }: Props) => {
  const [address, setAddress] = useState({ street_address: "", city: "", state: "", zip_code: "" });
  const [coordinates, setCoordinates] = useState("");
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const pinned = business ? mapPosition(business) : null;

  useEffect(() => {
    if (!business) return;
    setAddress({
      street_address: business.street_address ?? "",
      city: business.city ?? "",
      state: business.state ?? "",
      zip_code: business.zip_code ?? "",
    });
    // Unconfirmed coordinates are never pre-filled, so they cannot be approved by accident.
    const current = verifiedPosition(business);
    setCoordinates(current ? current.join(", ") : "");
    setChecked(false);
  }, [business]);

  const position = parseCoordinates(coordinates);
  const addressText = formatListingAddress({ ...address, name: "", location_lat: null, location_lng: null });

  const save = async (changes: TablesUpdate<"businesses">, message: string) => {
    if (!business) return;
    setSaving(true);
    const { data, error } = await supabase.from("businesses").update(changes).eq("id", business.id).select("*").single();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(message);
    onSaved(data);
    onClose();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!position || !checked) return;
    void save({
      street_address: address.street_address.trim() || null,
      city: address.city.trim() || null,
      state: address.state.trim() || null,
      zip_code: address.zip_code.trim() || null,
      location_lat: position[0],
      location_lng: position[1],
      location_source: "admin_verified",
      location_verified_at: new Date().toISOString(),
    }, "Map location verified");
  };

  return (
    <Dialog open={Boolean(business)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Set location</DialogTitle>
          <DialogDescription>
            {business?.name}. Confirm the address with the business or its own website, then paste the coordinates of its entrance.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {addressFields.map((field) => (
            <div key={field.key} className="space-y-1">
              <Label htmlFor={`location-${field.key}`}>{field.label}</Label>
              <Input
                id={`location-${field.key}`}
                value={address[field.key]}
                onChange={(e) => { setAddress((current) => ({ ...current, [field.key]: e.target.value })); setChecked(false); }}
              />
            </div>
          ))}
          {addressText && (
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`} target="_blank" rel="noopener noreferrer" className="block text-xs text-primary hover:underline">
              Look up this address in Google Maps
            </a>
          )}
          <div className="space-y-1">
            <Label htmlFor="location-coordinates">Coordinates (latitude, longitude)</Label>
            <Input id="location-coordinates" value={coordinates} placeholder="33.60264, -84.54471" onChange={(e) => { setCoordinates(e.target.value); setChecked(false); }} />
            {coordinates && !position && <p className="text-xs text-destructive">Enter both numbers, separated by a comma.</p>}
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="location-checked" checked={checked} onCheckedChange={(value) => setChecked(value === true)} />
            <Label htmlFor="location-checked" className="text-xs leading-5">I checked that this point is this branch at this address.</Label>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {pinned && (
              <Button type="button" variant="outline" disabled={saving} onClick={() => void save({ location_lat: null, location_lng: null, location_source: null, location_verified_at: null }, "Map pin removed")}>
                Remove pin
              </Button>
            )}
            <Button type="submit" disabled={saving || !position || !checked}>{saving ? "Saving..." : "Save verified location"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default BusinessLocationDialog;
