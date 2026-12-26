/**
 * Leaflet renders a string label as HTML. Wrapping stored text in an element keeps
 * it as text, whatever a listing is named.
 */
export const textLabel = (text: string): HTMLSpanElement => {
  const label = document.createElement("span");
  label.textContent = text;
  return label;
};
