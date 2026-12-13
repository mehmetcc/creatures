import { ROOMS } from "../data";
import { store } from "../store";
import { escapeHtml, iconSvg } from "./icons";

export interface PhotoModalContext {
  capture(): string | null;
  close(): void;
}

/**
 * Photo booth modal: one fresh capture per mount, then a taped-up gallery.
 * Capturing on mount (not on every re-render) keeps the preview stable while
 * the player types a caption.
 */
export function mountPhotoModal(ctx: PhotoModalContext, body: HTMLElement): void {
  renderPhotoModal(ctx, body, ctx.capture());
}

function renderPhotoModal(
  ctx: PhotoModalContext,
  body: HTMLElement,
  captured: string | null
): void {
  body.innerHTML = `
    <div class="cc-photo-modal">
      <div class="cc-photo-preview">
        ${
          captured
            ? `<div class="cc-photo-frame"><img src="${escapeHtml(captured)}" alt="Fresh polaroid preview" /></div>`
            : `<div class="cc-photo-frame">The lens cap is still on. Slip back to the room and try again.</div>`
        }
      </div>
      <input
        type="text"
        class="cc-photo-caption"
        id="cc-photo-caption"
        maxlength="60"
        placeholder="name this afternoon"
        autocomplete="off"
      />
      <div class="cc-photo-actions">
        <button type="button" class="cc-btn is-primary" id="cc-photo-save" ${captured ? "" : "disabled"}>
          Save polaroid
        </button>
        <button type="button" class="cc-btn" id="cc-photo-done">Done</button>
      </div>
      ${buildPhotoGridHtml()}
    </div>
  `;

  const captionInput =
    body.querySelector<HTMLInputElement>("#cc-photo-caption");

  body
    .querySelector<HTMLButtonElement>("#cc-photo-save")
    ?.addEventListener("click", () => {
      if (!captured) return;
      const photo = store.addWorldPhoto(
        captured,
        captionInput?.value ?? "",
        store.getState().currentRoom
      );
      if (!photo) return;
      // Re-mount so the next frame is fresh and the gallery shows the new card.
      mountPhotoModal(ctx, body);
    });

  body
    .querySelector<HTMLButtonElement>("#cc-photo-done")
    ?.addEventListener("click", () => ctx.close());

  body.querySelectorAll<HTMLElement>("[data-photo-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.photoDel;
      if (!id) return;
      if (store.deleteWorldPhoto(id)) mountPhotoModal(ctx, body);
    });
  });

  if (captured) captionInput?.focus();
}

function buildPhotoGridHtml(): string {
  const photos = store.getState().worldPhotos;
  if (photos.length === 0) {
    return `
      <div class="cc-photo-grid">
        <div class="cc-photo-empty">No polaroids on the wall yet.</div>
      </div>
    `;
  }

  const cards = photos
    .map((photo) => {
      const place = ROOMS[photo.room]?.name ?? "Town";
      return `
        <div class="cc-photo-card">
          <img
            class="cc-photo-thumb"
            src="${escapeHtml(photo.dataUrl)}"
            alt="${escapeHtml(photo.caption)}"
          />
          <div class="cc-photo-card-caption">${escapeHtml(photo.caption)}</div>
          <div class="cc-photo-card-meta">${escapeHtml(place)} &middot; ${escapeHtml(formatPhotoDate(photo.createdAt))}</div>
          <button
            type="button"
            class="cc-photo-del"
            data-photo-del="${escapeHtml(photo.id)}"
            title="Delete polaroid"
            aria-label="Delete polaroid"
          >
            ${iconSvg("trash")}
          </button>
        </div>
      `;
    })
    .join("");

  return `
    <div class="cc-photo-grid">
      ${cards}
    </div>
  `;
}

function formatPhotoDate(at: number): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "undated";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
