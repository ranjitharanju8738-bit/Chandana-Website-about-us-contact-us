/**
 * ============================================================
 *  Chandana Groups — Google Drive Image Gallery
 *  gdrive-gallery.js
 * ============================================================
 *
 *  HOW TO USE
 *  ----------
 *  1. Share your Google Drive folder publicly:
 *       Drive → Right-click folder → Share → "Anyone with the link" (Viewer)
 *
 *  2. Get your Folder ID from the URL:
 *       https://drive.google.com/drive/folders/FOLDER_ID_HERE
 *
 *  3. Get a Google API Key (free):
 *       https://console.cloud.google.com/
 *       → Create Project → Enable "Google Drive API" → Create API Key
 *       → Restrict key to "Google Drive API" for security
 *
 *  4. Paste your FOLDER_ID and API_KEY below.
 *
 *  5. Add this script + CSS to your HTML (see bottom of this file).
 * ============================================================
 */

const GDRIVE_CONFIG = {
  FOLDER_ID: "https://drive.google.com/drive/folders/1PJ-gVcr8OQgnPWpaOuj1ha4cuf9gX6Ns?usp=drive_link",   // ← Paste your Google Drive Folder ID
  API_KEY:   "AIzaSyCcK_M_0JOybEbSaLp8deiPdYrlTABQfZ0",     // ← Paste your Google API Key
  MAX_IMAGES: 50,                     // Max images to load (increase if needed)
  IMAGES_PER_PAGE: 12,               // Images shown per page (0 = show all)
  ORDER_BY: "name",                  // "name" | "createdTime" | "modifiedTime"
};

// ─────────────────────────────────────────────
//  Core Gallery Class
// ─────────────────────────────────────────────
class GDriveGallery {
  constructor(config) {
    this.config = config;
    this.images = [];
    this.currentPage = 0;
    this.lightboxIndex = 0;
    this.container = null;
  }

  // Fetch image list from Google Drive API
  async fetchImages() {
    const { FOLDER_ID, API_KEY, MAX_IMAGES, ORDER_BY } = this.config;

    const query = encodeURIComponent(
      `'${FOLDER_ID}' in parents and mimeType contains 'image/' and trashed = false`
    );
    const fields = encodeURIComponent(
      "files(id,name,mimeType,thumbnailLink,webContentLink)"
    );
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&key=${API_KEY}&fields=${fields}&orderBy=${ORDER_BY}&pageSize=${MAX_IMAGES}`;

    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error?.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.files || [];
  }

  // Build thumbnail URL (high-quality version of Drive thumbnail)
  thumbUrl(file) {
    // s400 = 400px wide thumbnail served by Google
    if (file.thumbnailLink) {
      return file.thumbnailLink.replace(/=s\d+/, "=s600");
    }
    // Fallback: direct export (works for images shared publicly)
    return `https://drive.google.com/thumbnail?id=${file.id}&sz=w600`;
  }

  // Build full-size URL for lightbox
  fullUrl(file) {
    return `https://drive.google.com/uc?export=view&id=${file.id}`;
  }

  // Render gallery HTML into the container element
  render() {
    const { IMAGES_PER_PAGE } = this.config;
    if (!this.container) return;

    const start = this.currentPage * IMAGES_PER_PAGE;
    const pageImages =
      IMAGES_PER_PAGE > 0
        ? this.images.slice(start, start + IMAGES_PER_PAGE)
        : this.images;

    const grid = this.container.querySelector(".gdg-grid");
    grid.innerHTML = pageImages
      .map(
        (file, i) => `
        <div class="gdg-item" data-index="${start + i}" role="button" tabindex="0"
             aria-label="View ${file.name}">
          <div class="gdg-thumb-wrap">
            <img
              class="gdg-thumb"
              src="${this.thumbUrl(file)}"
              alt="${file.name}"
              loading="lazy"
            />
            <div class="gdg-overlay">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                <line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
              </svg>
            </div>
          </div>
          <p class="gdg-caption">${file.name.replace(/\.[^.]+$/, "")}</p>
        </div>`
      )
      .join("");

    // Pagination
    if (IMAGES_PER_PAGE > 0) {
      const totalPages = Math.ceil(this.images.length / IMAGES_PER_PAGE);
      const pag = this.container.querySelector(".gdg-pagination");
      if (totalPages > 1) {
        pag.innerHTML = `
          <button class="gdg-page-btn" id="gdg-prev" ${this.currentPage === 0 ? "disabled" : ""}>
            &#8592; Prev
          </button>
          <span class="gdg-page-info">Page ${this.currentPage + 1} of ${totalPages}</span>
          <button class="gdg-page-btn" id="gdg-next" ${this.currentPage >= totalPages - 1 ? "disabled" : ""}>
            Next &#8594;
          </button>`;
        pag.querySelector("#gdg-prev")?.addEventListener("click", () => {
          this.currentPage--;
          this.render();
          this.container.scrollIntoView({ behavior: "smooth" });
        });
        pag.querySelector("#gdg-next")?.addEventListener("click", () => {
          this.currentPage++;
          this.render();
          this.container.scrollIntoView({ behavior: "smooth" });
        });
      } else {
        pag.innerHTML = "";
      }
    }

    // Bind click / keyboard events on items
    grid.querySelectorAll(".gdg-item").forEach((el) => {
      const open = () => {
        const idx = parseInt(el.dataset.index, 10);
        this.openLightbox(idx);
      };
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") open();
      });
    });
  }

  // ── Lightbox ──────────────────────────────
  openLightbox(index) {
    this.lightboxIndex = index;
    const lb = document.getElementById("gdg-lightbox");
    lb.classList.add("gdg-lb-open");
    this.updateLightbox();
    document.body.style.overflow = "hidden";
  }

  closeLightbox() {
    document.getElementById("gdg-lightbox").classList.remove("gdg-lb-open");
    document.body.style.overflow = "";
  }

  updateLightbox() {
    const file = this.images[this.lightboxIndex];
    const img = document.getElementById("gdg-lb-img");
    const cap = document.getElementById("gdg-lb-caption");
    const counter = document.getElementById("gdg-lb-counter");

    img.src = "";                   // clear first to show loader
    img.src = this.fullUrl(file);
    cap.textContent = file.name.replace(/\.[^.]+$/, "");
    counter.textContent = `${this.lightboxIndex + 1} / ${this.images.length}`;

    document.getElementById("gdg-lb-prev").disabled = this.lightboxIndex === 0;
    document.getElementById("gdg-lb-next").disabled =
      this.lightboxIndex === this.images.length - 1;
  }

  // ── Bootstrap ─────────────────────────────
  async init(containerSelector) {
    this.container = document.querySelector(containerSelector);
    if (!this.container) {
      console.error(`GDriveGallery: container "${containerSelector}" not found.`);
      return;
    }

    // Inject gallery skeleton
    this.container.innerHTML = `
      <div class="gdg-status">
        <div class="gdg-spinner"></div>
        <p>Loading gallery…</p>
      </div>
      <div class="gdg-grid" style="display:none"></div>
      <div class="gdg-pagination"></div>`;

    // Inject lightbox (once)
    if (!document.getElementById("gdg-lightbox")) {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div id="gdg-lightbox" role="dialog" aria-modal="true" aria-label="Image lightbox">
          <button class="gdg-lb-close" id="gdg-lb-close" aria-label="Close">&times;</button>
          <button class="gdg-lb-nav" id="gdg-lb-prev" aria-label="Previous">&#8592;</button>
          <div class="gdg-lb-content">
            <div class="gdg-lb-loader"></div>
            <img id="gdg-lb-img" src="" alt="Gallery image" />
            <p id="gdg-lb-caption"></p>
            <span id="gdg-lb-counter"></span>
          </div>
          <button class="gdg-lb-nav" id="gdg-lb-next" aria-label="Next">&#8594;</button>
        </div>`
      );

      // Lightbox controls
      document.getElementById("gdg-lb-close").addEventListener("click", () =>
        this.closeLightbox()
      );
      document.getElementById("gdg-lb-prev").addEventListener("click", () => {
        if (this.lightboxIndex > 0) {
          this.lightboxIndex--;
          this.updateLightbox();
        }
      });
      document.getElementById("gdg-lb-next").addEventListener("click", () => {
        if (this.lightboxIndex < this.images.length - 1) {
          this.lightboxIndex++;
          this.updateLightbox();
        }
      });
      document.getElementById("gdg-lightbox").addEventListener("click", (e) => {
        if (e.target.id === "gdg-lightbox") this.closeLightbox();
      });
      document.addEventListener("keydown", (e) => {
        const lb = document.getElementById("gdg-lightbox");
        if (!lb.classList.contains("gdg-lb-open")) return;
        if (e.key === "ArrowLeft" && this.lightboxIndex > 0) {
          this.lightboxIndex--;
          this.updateLightbox();
        }
        if (e.key === "ArrowRight" && this.lightboxIndex < this.images.length - 1) {
          this.lightboxIndex++;
          this.updateLightbox();
        }
        if (e.key === "Escape") this.closeLightbox();
      });
    }

    // Validate config
    if (
      this.config.FOLDER_ID === "YOUR_FOLDER_ID_HERE" ||
      this.config.API_KEY === "YOUR_API_KEY_HERE"
    ) {
      this.showError(
        "⚙️ Setup required — please set your <code>FOLDER_ID</code> and <code>API_KEY</code> in <code>gdrive-gallery.js</code>."
      );
      return;
    }

    // Fetch & render
    try {
      this.images = await this.fetchImages();
      const status = this.container.querySelector(".gdg-status");
      const grid = this.container.querySelector(".gdg-grid");

      if (this.images.length === 0) {
        status.innerHTML = "<p>No images found in this folder.</p>";
        return;
      }

      status.style.display = "none";
      grid.style.display = "grid";
      this.render();
    } catch (err) {
      this.showError(`Failed to load gallery: ${err.message}`);
      console.error("GDriveGallery error:", err);
    }
  }

  showError(html) {
    const status = this.container?.querySelector(".gdg-status");
    if (status) {
      status.innerHTML = `<p class="gdg-error">⚠️ ${html}</p>`;
    }
  }
}

// ─────────────────────────────────────────────
//  Auto-initialise when DOM is ready
// ─────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  const gallery = new GDriveGallery(GDRIVE_CONFIG);
  gallery.init("#gdrive-gallery");
});


/* ============================================================
   STEP-BY-STEP INTEGRATION GUIDE
   ============================================================

   1. ADD this <section> to your HTML (e.g. chandana_final2.html),
      before the <footer>:

   ──────────────────────────────────────────────────────────
   <!-- ── PHOTO GALLERY ── -->
   <section class="gallery-sec" id="gallery">
     <div class="container text-center mb-4">
       <h2 class="sec-ttl">Our <span>Gallery</span></h2>
       <div class="sec-bar mx-auto"></div>
       <p class="sec-sub">A glimpse into our work, events, and milestones.</p>
     </div>
     <div class="container">
       <div id="gdrive-gallery"></div>
     </div>
   </section>
   ──────────────────────────────────────────────────────────

   2. ADD the nav link in your navbar <ul>:
      <li><a class="nav-link" href="#gallery" data-target="#gallery">Gallery</a></li>

   3. ADD the CSS (copy the <style> block below into chandana-style.css
      or paste it inside a <style> tag in your HTML <head>).

   4. ADD the script at the bottom of <body>, AFTER your other scripts:
      <script src="gdrive-gallery.js"></script>

   ============================================================
   CSS — paste into chandana-style.css or a <style> tag
   ============================================================

   .gallery-sec {
     padding: 60px 0 80px;
     background: #f8f9ff;
   }

   #gdrive-gallery {
     min-height: 200px;
   }

   .gdg-status {
     display: flex;
     flex-direction: column;
     align-items: center;
     gap: 12px;
     padding: 60px 0;
     color: #666;
   }

   .gdg-spinner {
     width: 40px;
     height: 40px;
     border: 4px solid #e0e0e0;
     border-top-color: #1a3a6c;
     border-radius: 50%;
     animation: gdg-spin 0.8s linear infinite;
   }

   @keyframes gdg-spin {
     to { transform: rotate(360deg); }
   }

   .gdg-error {
     color: #c0392b;
     background: #fdf0ee;
     border: 1px solid #f5c6c0;
     padding: 12px 20px;
     border-radius: 8px;
   }

   .gdg-grid {
     display: grid;
     grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
     gap: 20px;
     margin-bottom: 32px;
   }

   .gdg-item {
     cursor: pointer;
     border-radius: 12px;
     overflow: hidden;
     background: #fff;
     box-shadow: 0 2px 12px rgba(0,0,0,0.08);
     transition: transform 0.25s ease, box-shadow 0.25s ease;
     outline: none;
   }

   .gdg-item:hover,
   .gdg-item:focus-visible {
     transform: translateY(-4px);
     box-shadow: 0 8px 28px rgba(26,58,108,0.18);
   }

   .gdg-thumb-wrap {
     position: relative;
     overflow: hidden;
     aspect-ratio: 4/3;
     background: #eef0f6;
   }

   .gdg-thumb {
     width: 100%;
     height: 100%;
     object-fit: cover;
     transition: transform 0.4s ease;
     display: block;
   }

   .gdg-item:hover .gdg-thumb {
     transform: scale(1.06);
   }

   .gdg-overlay {
     position: absolute;
     inset: 0;
     background: rgba(26,58,108,0.45);
     display: flex;
     align-items: center;
     justify-content: center;
     color: #fff;
     opacity: 0;
     transition: opacity 0.25s ease;
   }

   .gdg-item:hover .gdg-overlay,
   .gdg-item:focus-visible .gdg-overlay {
     opacity: 1;
   }

   .gdg-caption {
     padding: 8px 12px;
     font-size: 0.8rem;
     color: #555;
     white-space: nowrap;
     overflow: hidden;
     text-overflow: ellipsis;
     margin: 0;
   }

   .gdg-pagination {
     display: flex;
     align-items: center;
     justify-content: center;
     gap: 16px;
     margin-top: 8px;
   }

   .gdg-page-btn {
     background: #1a3a6c;
     color: #fff;
     border: none;
     padding: 8px 22px;
     border-radius: 6px;
     cursor: pointer;
     font-size: 0.9rem;
     transition: background 0.2s;
   }

   .gdg-page-btn:hover:not(:disabled) {
     background: #274e8c;
   }

   .gdg-page-btn:disabled {
     background: #c0c8d8;
     cursor: not-allowed;
   }

   .gdg-page-info {
     font-size: 0.9rem;
     color: #555;
   }

   /* Lightbox */
   #gdg-lightbox {
     display: none;
     position: fixed;
     inset: 0;
     background: rgba(0,0,0,0.92);
     z-index: 9999;
     align-items: center;
     justify-content: center;
     gap: 16px;
   }

   #gdg-lightbox.gdg-lb-open {
     display: flex;
   }

   .gdg-lb-content {
     position: relative;
     display: flex;
     flex-direction: column;
     align-items: center;
     max-width: 90vw;
     max-height: 90vh;
   }

   .gdg-lb-loader {
     position: absolute;
     width: 40px;
     height: 40px;
     border: 4px solid rgba(255,255,255,0.2);
     border-top-color: #fff;
     border-radius: 50%;
     animation: gdg-spin 0.8s linear infinite;
     top: 50%;
     left: 50%;
     transform: translate(-50%, -50%);
     pointer-events: none;
   }

   #gdg-lb-img {
     max-width: 85vw;
     max-height: 80vh;
     border-radius: 8px;
     box-shadow: 0 8px 40px rgba(0,0,0,0.6);
     display: block;
   }

   #gdg-lb-caption {
     color: #ddd;
     font-size: 0.9rem;
     margin-top: 10px;
     text-align: center;
   }

   #gdg-lb-counter {
     color: #888;
     font-size: 0.8rem;
     margin-top: 4px;
   }

   .gdg-lb-close {
     position: fixed;
     top: 18px;
     right: 22px;
     background: none;
     border: none;
     color: #fff;
     font-size: 2.2rem;
     cursor: pointer;
     line-height: 1;
     opacity: 0.8;
     transition: opacity 0.2s;
     z-index: 10000;
   }

   .gdg-lb-close:hover { opacity: 1; }

   .gdg-lb-nav {
     background: rgba(255,255,255,0.12);
     border: none;
     color: #fff;
     font-size: 1.8rem;
     width: 48px;
     height: 48px;
     border-radius: 50%;
     cursor: pointer;
     display: flex;
     align-items: center;
     justify-content: center;
     transition: background 0.2s;
     flex-shrink: 0;
   }

   .gdg-lb-nav:hover:not(:disabled) { background: rgba(255,255,255,0.25); }
   .gdg-lb-nav:disabled { opacity: 0.25; cursor: not-allowed; }

   @media (max-width: 600px) {
     .gdg-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; }
     .gdg-lb-nav { display: none; }
   }
   ============================================================ */
