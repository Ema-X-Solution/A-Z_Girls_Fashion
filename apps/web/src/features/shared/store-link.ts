// The store is served from the same host as the dashboard (the store on "/",
// the dashboard on "/admin"), so the product page link is built from the
// origin the dashboard is open on.
export const storeProductLink = (slug: string) =>
  `${window.location.origin}/p/${slug}`;

export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Older or non-secure contexts have no async clipboard.
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}
