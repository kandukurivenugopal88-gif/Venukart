import { useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Bell, Check,
  CircleHelp, ExternalLink, Facebook, Heart, Instagram, Leaf, LockKeyhole, Menu,
  MessageCircle, Play, RefreshCw, Search, Send, ShoppingBag, Sparkles, Star,
  Wallet, X, Youtube,
} from "lucide-react";

const socialLinks = [
  { name: "Facebook", href: "https://www.facebook.com/share/1KiEcRVibE/", icon: Facebook },
  { name: "Instagram", href: "https://www.instagram.com/venukart2026?dmpr=MXBrN2RmaTlybGVzaA==", icon: Instagram },
  { name: "YouTube", href: "https://youtube.com/@venukart?si=0l3Is1W9Cq8dpguh", icon: Youtube },
];

const visitorId = (() => {
  let id = localStorage.getItem("venukart-visitor");
  if (!id) {
    id = crypto.randomUUID().replace(/-/g, "");
    localStorage.setItem("venukart-visitor", id);
  }
  return id;
})();

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    ...options,
    headers,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Something went wrong. Please try again.");
  }
  return response.status === 204 ? null : response.json();
}

function formatPrice(value, fallback = "See price") {
  const price = String(value || "").trim();
  if (!price) return fallback;
  return price.startsWith("₹") ? price : `₹${price}`;
}

function formatRating(value) {
  return Number(value ?? 5).toFixed(1);
}

function openShoppingLink(product) {
  api(`/api/products/${product.id}/click`, { method: "POST" })
    .catch((error) => console.error("Could not record the shopping link click.", error));
  window.open(product.shopping_url, "_blank", "noopener,noreferrer");
}

function Header({ isAdmin = false }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Venukart home">
        <img src="/images/venukart-logo.jpg" alt="" />
        <span>venu<span className="brand-k">k</span>art</span>
      </a>
      {isAdmin ? (
        <a className="header-link" href="/"><ArrowLeft size={16} /> Back to the shop</a>
      ) : (
        <>
          <nav className={menuOpen ? "main-nav nav-open" : "main-nav"} aria-label="Main navigation">
            <a href="/#discover" onClick={() => setMenuOpen(false)}>Discover</a>
            <a href="/#our-story" onClick={() => setMenuOpen(false)}>Our story</a>
            <a href="/#community" onClick={() => setMenuOpen(false)}>Community</a>
          </nav>
          <a className="header-cta" href="/#discover">Find your next favourite <ArrowUpRight size={16} /></a>
          <button className="menu-toggle" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle menu">
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </>
      )}
    </header>
  );
}

function SectionTitle({ eyebrow, title, copy, link, onClick }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {copy && <p>{copy}</p>}
      </div>
      {link && <button className="text-link" onClick={onClick}>{link}<ArrowRight size={17} /></button>}
    </div>
  );
}

function AdSlot() {
  const adRef = useRef(null);
  const client = import.meta.env.VITE_ADSENSE_CLIENT;
  const slot = import.meta.env.VITE_ADSENSE_SLOT;

  useEffect(() => {
    if (!client || !slot || !adRef.current) return;
    let script = document.querySelector("script[data-venukart-ads]");
    if (!script) {
      script = document.createElement("script");
      script.dataset.venukartAds = "true";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch (error) {
        console.error("Could not load the configured ad slot.", error);
      }
    }, { once: true });
  }, [client, slot]);

  if (client && slot) {
    return (
      <div className="ad-wrap">
        <span className="ad-label">Advertisement</span>
        <ins ref={adRef} className="adsbygoogle ad-unit" style={{ display: "block" }}
          data-ad-client={client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
      </div>
    );
  }
  return (
    <div className="ad-placeholder">
      <span className="ad-label">A little space for good things</span>
      <span>Ad space · partner with Venukart</span>
      <a href="mailto:hello@venukart.in">Enquire about advertising <ArrowUpRight size={14} /></a>
    </div>
  );
}

function ProductCard({ product, liked, onLike, onDetails }) {
  const cardRef = useRef(null);
  useEffect(() => {
    if (!cardRef.current) return undefined;
    let sent = false;
    const record = () => {
      if (sent) return;
      sent = true;
      api(`/api/products/${product.id}/view`, {
        method: "POST",
        body: JSON.stringify({ visitorId }),
      }).catch((error) => console.error("Could not record the product view.", error));
    };
    if (!("IntersectionObserver" in window)) {
      record();
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        record();
        observer.disconnect();
      }
    }, { threshold: 0.35 });
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [product.id]);

  return (
    <article className="product-card" ref={cardRef}>
      <div className="product-media">
        <button className="image-button" onClick={() => onDetails(product)} aria-label={`See details for ${product.title}`}>
          <img src={product.image_url || "https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=900&q=85"} alt={product.title} loading="lazy" />
          {product.media_type === "video" && <span className="video-indicator"><Play size={14} fill="currentColor" /> Video pick</span>}
        </button>
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <button className={liked ? "like-button is-liked" : "like-button"} aria-label={liked ? "Unlike product" : "Like product"} onClick={() => onLike(product)}>
          <Heart size={18} fill={liked ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="product-copy">
        <div className="product-category">{product.category}<span>{Number(product.likes || 0)} liked this</span></div>
        <button className="product-title" onClick={() => onDetails(product)}>{product.title}</button>
        <div className="product-bottom">
          <div className="product-price-rating">
            <strong>{formatPrice(product.price)}</strong>
            <span className="product-rating" aria-label={`${formatRating(product.rating)} out of 5 stars`}><Star size={13} fill="currentColor" /> {formatRating(product.rating)}</span>
          </div>
          <button className="shop-button" onClick={() => openShoppingLink(product)}>Shop this find <ArrowUpRight size={14} /></button>
        </div>
      </div>
    </article>
  );
}

function ProductDetails({ product, liked, onLike, onClose }) {
  const [activeMedia, setActiveMedia] = useState("video");
  if (!product) return null;
  const hasVideo = product.media_type === "video" && Boolean(product.media_url);
  const hasProductPhoto = Boolean(product.image_url);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="product-modal" role="dialog" aria-modal="true" aria-label={`${product.title} details`}>
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <div className="modal-media">
          {hasVideo && activeMedia === "video"
            ? <video src={product.media_url} poster={product.image_url} controls playsInline />
            : <img src={product.image_url} alt={product.title} />}
          {hasVideo && hasProductPhoto && (
            <div className="media-switcher" role="group" aria-label="Product media">
              <button type="button" className={activeMedia === "video" ? "selected" : ""} aria-pressed={activeMedia === "video"} onClick={() => setActiveMedia("video")}>Video</button>
              <button type="button" className={activeMedia === "photo" ? "selected" : ""} aria-pressed={activeMedia === "photo"} onClick={() => setActiveMedia("photo")}>Photo</button>
            </div>
          )}
        </div>
        <div className="modal-copy">
          <span className="eyebrow">{product.category} · a Venukart find</span>
          <h2>{product.title}</h2>
          <p>{product.description || "A thoughtful find, picked just for you."}</p>
          <strong className="modal-price">{formatPrice(product.price, "Check the latest price")}</strong>
          <span className="modal-rating"><Star size={15} fill="currentColor" /> {formatRating(product.rating)} / 5</span>
          {hasVideo && <span className="media-note"><Play size={14} /> {activeMedia === "video" ? "Watch the product video above" : "View the product photo above"}</span>}
          <div className="modal-actions">
            <button className="button-primary" onClick={() => openShoppingLink(product)}>View at the shop <ArrowUpRight size={17} /></button>
            <button className={liked ? "button-soft liked-action" : "button-soft"} onClick={() => onLike(product)}>
              <Heart size={17} fill={liked ? "currentColor" : "none"} /> {liked ? "You like this" : "Save this find"}
            </button>
          </div>
          <span className="affiliate-note">We may earn a small commission when you shop through our links, at no extra cost to you.</span>
        </div>
      </section>
    </div>
  );
}

function ChatWidget({ onDetails }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    { role: "bot", text: "Hey there! I’m your Venukart helper. Looking for a product, photo, video or shopping link? Ask me anything. ✨" },
  ]);
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  async function send(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    setMessage("");
    setMessages((items) => [...items, { role: "user", text }]);
    setBusy(true);
    try {
      const response = await api("/api/chat", { method: "POST", body: JSON.stringify({ message: text }) });
      setMessages((items) => [...items, { role: "bot", text: response.reply, products: response.products }]);
    } catch (error) {
      setMessages((items) => [...items, { role: "bot", text: error.message }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-widget">
      {open && (
        <section className="chat-panel" aria-label="Venukart product help">
          <div className="chat-head">
            <span className="chat-avatar"><Sparkles size={17} /></span>
            <div><strong>Venukart helper</strong><span>Here to help you find a favourite</span></div>
            <button onClick={() => setOpen(false)} aria-label="Close chat"><X size={18} /></button>
          </div>
          <div className="chat-messages" ref={listRef}>
            {messages.map((item, index) => (
              <div key={`${index}-${item.role}`} className={`chat-message ${item.role}`}>
                <p>{item.text}</p>
                {item.products?.map((product) => (
                  <div className="chat-product" key={product.id}>
                    <img src={product.image_url} alt="" />
                    <div><strong>{product.title}</strong><span>{formatPrice(product.price, product.category)}</span></div>
                    <button onClick={() => openShoppingLink(product)} aria-label={`Shop ${product.title}`}><ArrowUpRight size={16} /></button>
                    <button onClick={() => onDetails(product)} aria-label={`Details for ${product.title}`}><CircleHelp size={16} /></button>
                  </div>
                ))}
              </div>
            ))}
            {busy && <div className="chat-typing">Finding a lovely pick<span> ···</span></div>}
          </div>
          <form className="chat-form" onSubmit={send}>
            <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about a product..." aria-label="Your message" />
            <button type="submit" disabled={!message.trim() || busy} aria-label="Send message"><Send size={17} /></button>
          </form>
        </section>
      )}
      <button className="chat-launcher" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close help chat" : "Chat for product help"}>
        {open ? <X size={21} /> : <><MessageCircle size={20} /><span>Need a hand?</span></>}
      </button>
    </div>
  );
}

function Footer() {
  return (
    <footer className="site-footer" id="community">
      <div className="footer-main">
        <div className="footer-brand">
          <a className="brand" href="/"><img src="/images/venukart-logo.jpg" alt="" /><span>venu<span className="brand-k">k</span>art</span></a>
          <p>Good finds. Good feelings.<br />A little more joy in your everyday.</p>
          <div className="socials">
            {socialLinks.map((social) => (
              <a key={social.name} href={social.href} target="_blank" rel="noopener noreferrer" aria-label={`Venukart on ${social.name}`} title={social.name}><social.icon size={16} /></a>
            ))}
          </div>
        </div>
        <div className="footer-links">
          <div><strong>Explore</strong><a href="/#discover">Our finds</a><a href="/#our-story">Our story</a><a href="/#community">Say hello</a></div>
          <div><strong>The small print</strong><a href="/#affiliate-note">Affiliate disclosure</a><a href="/#privacy">Privacy</a><a href="/admin">Admin sign in</a></div>
        </div>
        <div className="footer-note"><Leaf size={19} /><p>We look for things worth sharing, so you can spend a little less time scrolling and a little more time enjoying.</p></div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Venukart. All rights reserved.</span>
        <span id="privacy">Likes are saved in your browser; anonymous visitor IDs count product views. Ad partners may use cookies when ads are enabled.</span>
        <span>Some links are affiliate links. We may earn a commission, at no extra cost to you.</span>
      </div>
    </footer>
  );
}

function Storefront() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [likedIds, setLikedIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem("venukart-likes") || "[]"); } catch { return []; }
  });
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [error, setError] = useState("");
  const [mobileSearch, setMobileSearch] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  async function loadProducts() {
    try {
      const [items, cats] = await Promise.all([
        api(`/api/products?category=${encodeURIComponent(category)}&q=${encodeURIComponent(search)}`),
        api("/api/categories"),
      ]);
      setProducts(items);
      setCategories(["All", ...cats]);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => { loadProducts(); }, [category, search]);

  async function toggleLike(product) {
    const liked = !likedIds.includes(product.id);
    setLikedIds((current) => {
      const next = liked ? [...current, product.id] : current.filter((id) => id !== product.id);
      localStorage.setItem("venukart-likes", JSON.stringify(next));
      return next;
    });
    setProducts((current) => current.map((item) => item.id === product.id ? { ...item, likes: Math.max(0, Number(item.likes || 0) + (liked ? 1 : -1)) } : item));
    setSelectedProduct((current) => current?.id === product.id ? { ...current, likes: Math.max(0, Number(current.likes || 0) + (liked ? 1 : -1)) } : current);
    try {
      await api(`/api/products/${product.id}/like`, { method: "POST", body: JSON.stringify({ visitorId, liked }) });
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-kicker"><span className="kicker-spark">✳</span> A LITTLE SOMETHING GOOD</div>
            <h1>Find your next<br /><span>favourite thing.</span></h1>
            <p>Thoughtful finds for your home, your style and all the in-between moments. Picked with care, shared with love.</p>
            <a className="button-primary hero-button" href="#discover">Come find it <ArrowDown size={17} /></a>
            <div className="hero-proof"><span className="proof-avatars"><i>V</i><i>♡</i><i>✳</i></span><span>Little finds, loved by our community</span><span className="proof-stars"><Star size={13} fill="currentColor" /> 4.9</span></div>
          </div>
          <div className="hero-art">
            <div className="hero-image-frame">
              <img src="https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=1100&q=90" alt="Beautifully styled everyday objects" />
              <span className="image-sticker"><Sparkles size={16} /> the good stuff</span>
            </div>
            <div className="hero-note"><span className="note-icon"><Heart size={15} fill="currentColor" /></span><span><strong>Made for everyday joy</strong><small>little things, lovely living</small></span></div>
            <span className="hero-doodle">✳</span>
          </div>
          <span className="hero-bottom-note">SCROLL A LITTLE <ArrowDown size={13} /></span>
        </section>

        <section className="values-strip" aria-label="Our values">
          <span><Sparkles size={16} /> Thoughtfully picked</span><i>✳</i><span><Heart size={16} /> Loved by real people</span><i>✳</i><span><BadgeCheck size={16} /> Easy, honest links</span>
        </section>

        <section className="discover-section section-pad" id="discover">
          <SectionTitle eyebrow="THE LITTLE THINGS WE LOVE" title={<>Good finds, <em>good feelings.</em></>} copy="A small edit of things that make ordinary days feel a bit more special." link="Our little promise" onClick={() => document.getElementById("our-story")?.scrollIntoView({ behavior: "smooth" })} />
          <div className="shop-toolbar">
            <div className="category-pills">
              {categories.map((item) => <button key={item} className={category === item ? "category-pill active" : "category-pill"} onClick={() => setCategory(item)}>{item}</button>)}
            </div>
            <div className={mobileSearch ? "search-box search-open" : "search-box"}>
              <Search size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find something lovely..." aria-label="Search products" />
              <button className="search-clear" onClick={() => { setSearch(""); setMobileSearch(false); }} aria-label="Clear search"><X size={15} /></button>
            </div>
            <button className="mobile-search-toggle" onClick={() => setMobileSearch((value) => !value)} aria-label="Search"><Search size={19} /></button>
          </div>
          {error && <div className="inline-error" role="alert">{error}</div>}
          {products.length ? (
            <>
              {products.filter((product) => product.media_type !== "video").length > 0 && (
                <section className="media-shelf" aria-labelledby="photo-finds-title">
                  <div className="media-shelf-heading"><span className="eyebrow">SHOP BY PHOTO</span><h3 id="photo-finds-title">Photo finds</h3></div>
                  <div className="product-grid">
                    {products.filter((product) => product.media_type !== "video").map((product) => (
                      <ProductCard key={product.id} product={product} liked={likedIds.includes(product.id)} onLike={toggleLike} onDetails={setSelectedProduct} />
                    ))}
                  </div>
                </section>
              )}
              {products.filter((product) => product.media_type === "video").length > 0 && (
                <section className="media-shelf" aria-labelledby="video-finds-title">
                  <div className="media-shelf-heading"><span className="eyebrow">WATCH & DISCOVER</span><h3 id="video-finds-title">Video finds</h3></div>
                  <div className="product-grid">
                    {products.filter((product) => product.media_type === "video").map((product) => (
                      <ProductCard key={product.id} product={product} liked={likedIds.includes(product.id)} onLike={toggleLike} onDetails={setSelectedProduct} />
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : !error ? (
            <div className="empty-products"><span>✿</span><h3>No finds just yet</h3><p>Try another search or category. Something lovely is around the corner.</p></div>
          ) : null}
          <AdSlot />
        </section>

        <section className="story-section section-pad" id="our-story">
          <div className="story-image">
            <img src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1000&q=85" alt="A warm, sunlit home with thoughtful details" loading="lazy" />
            <span className="story-caption"><span>✳</span> the little things matter</span>
          </div>
          <div className="story-copy">
            <span className="eyebrow">A NOTE FROM US</span>
            <h2>Less endless scrolling.<br /><em>More “oh, I love this.”</em></h2>
            <p>Venukart is a happy little corner of the internet for things we genuinely think you’ll enjoy. We bring the finds together; you choose what feels right for you.</p>
            <p id="affiliate-note">When you shop through one of our links, we may earn a small commission. It helps keep the good finds coming, and never changes your price.</p>
            <a className="text-link story-link" href="#affiliate-note">A little more about how we work <ArrowRight size={17} /></a>
          </div>
        </section>

        <section className="community-banner">
          <div className="community-decoration">✳</div>
          <span className="eyebrow">A LITTLE LOVE GOES A LONG WAY</span>
          <h2>Found something you love?<br /><em>Tell us about it.</em></h2>
          <p>Your likes help us discover what to find next.</p>
          <a className="button-primary banner-button" href="#discover"><Heart size={16} /> Find a favourite</a>
          <span className="banner-scribble">with love, Venukart ♡</span>
        </section>
      </main>
      <Footer />
      <ChatWidget onDetails={setSelectedProduct} />
      <ProductDetails key={selectedProduct?.id || "no-product"} product={selectedProduct} liked={selectedProduct ? likedIds.includes(selectedProduct.id) : false} onLike={toggleLike} onClose={() => setSelectedProduct(null)} />
    </>
  );
}

const productRatings = Array.from({ length: 40 }, (_, index) => ((index + 11) / 10).toFixed(1));

const blankProduct = {
  title: "", category: "Everyday", price: "", description: "", image_url: "",
  media_type: "image", media_url: "", shopping_url: "", badge: "", rating: 5, active: true,
};

function AdminLogin({ onLogin }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api("/api/admin/login", { method: "POST", body: JSON.stringify(form) });
      localStorage.setItem("venukart-admin-token", result.token);
      onLogin(result.email);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="admin-login-page">
      <section className="login-card">
        <a className="brand login-brand" href="/"><img src="/images/venukart-logo.jpg" alt="" /><span>venu<span className="brand-k">k</span>art</span></a>
        <span className="eyebrow">GOOD TO SEE YOU</span>
        <h1>Your little corner<br />of the dashboard.</h1>
        <p>Sign in to see what the community is loving.</p>
        <form onSubmit={submit} className="login-form">
          <label>Email address<input name="email" type="email" autoComplete="username" required placeholder="you@venukart.in" /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required placeholder="Your password" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="button-primary login-submit" disabled={busy}>{busy ? "Signing you in..." : "Sign in"} <ArrowRight size={17} /></button>
        </form>
        <div className="login-secure"><LockKeyhole size={15} /> Just for you, always.</div>
      </section>
      <div className="login-side"><span>✳</span><h2>Good finds.<br /><em>Lovely insights.</em></h2><p>Your community’s favourites, all in one place.</p></div>
    </main>
  );
}

function ProductEditor({ product, onClose, onSave }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mediaType, setMediaType] = useState(product.media_type || "image");
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    for (const fieldName of ["mediaFile", "productPhotoFile"]) {
      const file = form.get(fieldName);
      if (!(file instanceof File) || file.size === 0) form.delete(fieldName);
    }
    form.set("price", String(form.get("price") || "").trim().replace(/,/g, ""));
    form.set("active", String(product.id ? form.get("active") === "on" : true));
    setBusy(true);
    setError("");
    try {
      await onSave(form);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop admin-editor-backdrop">
      <section className="editor-modal" role="dialog" aria-modal="true" aria-label={product.id ? "Edit product" : "Add a product"}>
        <div className="editor-heading"><div><span className="eyebrow">YOUR LITTLE SHOP</span><h2>{product.id ? "A little update" : "Add a new find"}</h2></div><button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
        <form onSubmit={submit} className="editor-form">
          <label>Product name<input name="title" defaultValue={product.title} required placeholder="A lovely new find" /></label>
          <label>Find type<select name="media_type" value={mediaType} onChange={(event) => setMediaType(event.target.value)}><option value="image">Photo</option><option value="video">Video</option></select></label>
          <label className="upload-field">{mediaType === "image" ? "Upload a product photo" : "Upload a product video"}
            <input name="mediaFile" type="file" required={!product.id} accept={mediaType === "image" ? "image/jpeg,image/png,image/webp,image/gif" : "video/mp4,video/webm,video/quicktime"} />
            <span className="field-note">{mediaType === "image" ? "JPG, PNG, WebP or GIF · up to 15 MB" : "MP4, WebM or MOV · up to 100 MB"}</span>
          </label>
          {mediaType === "video" && (
            <label className="upload-field">Add a saree/product photo (optional)
              <input name="productPhotoFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
              <span className="field-note">{product.image_url ? "A product photo is saved already; upload a new one to replace it." : "This photo appears on the product card and can be viewed alongside the video · JPG, PNG, WebP or GIF · up to 15 MB"}</span>
            </label>
          )}
          <label className="price-label">Product price
            <span className="price-input-wrap"><span aria-hidden="true">₹</span><input name="price" type="text" inputMode="decimal" defaultValue={String(product.price || "").replace(/^₹\s*/, "").replace(/,/g, "")} required placeholder="0.00" /></span>
          </label>
          <label>Product rating<select name="rating" defaultValue={formatRating(product.rating)} required>
            {productRatings.map((rating) => <option key={rating} value={rating}>{rating} ★</option>)}
          </select></label>
          <label>Shopping link<input name="shopping_url" type="url" defaultValue={product.shopping_url} required placeholder="https://..." /></label>
          <input type="hidden" name="category" value={product.category || "Everyday"} />
          <input type="hidden" name="image_url" value={product.image_url || ""} />
          <input type="hidden" name="media_url" value={product.media_url || ""} />
          <input type="hidden" name="description" value={product.description || ""} />
          <input type="hidden" name="badge" value={product.badge || ""} />
          {product.id && <label className="checkbox-label"><input type="checkbox" name="active" defaultChecked={product.active !== 0 && product.active !== false} /> Show this find in the shop</label>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="editor-actions"><button type="button" className="button-soft" onClick={onClose}>Cancel</button><button type="submit" className="button-primary" disabled={busy}>{busy ? "Saving..." : "Save this find"} <Check size={16} /></button></div>
        </form>
      </section>
    </div>
  );
}

function AdminWallet({ token }) {
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedAccount, setSelectedAccount] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const authHeaders = { Authorization: `Bearer ${token}` };

  async function loadWallet() {
    setLoading(true);
    setError("");
    try {
      const result = await api("/api/admin/wallet", { headers: authHeaders });
      setWallet(result);
      if (result.accounts?.length && !selectedAccount) {
        setSelectedAccount(result.accounts[0].name);
      }
    } catch (requestError) {
      setWallet(null);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWallet();
    if (new URLSearchParams(window.location.search).get("wallet") === "connect_failed") {
      setError("AdSense connection did not complete. Please try connecting again.");
      window.history.replaceState(null, "", `${window.location.pathname}#wallet`);
    }
  }, []);

  async function connectAdsense() {
    setConnecting(true);
    setError("");
    try {
      const result = await api("/api/admin/adsense/connect", { headers: authHeaders });
      window.location.assign(result.url);
    } catch (requestError) {
      setError(requestError.message);
      setConnecting(false);
    }
  }

  async function saveAccount() {
    setSavingAccount(true);
    setError("");
    try {
      await api("/api/admin/wallet/account", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ accountName: selectedAccount }),
      });
      await loadWallet();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingAccount(false);
    }
  }

  const connectionFailed = new URLSearchParams(window.location.search).get("wallet") === "connect_failed";
  return (
    <div className="wallet-page">
      {error && <div className="inline-error" role="alert">{error}</div>}
      {loading && !wallet ? (
        <div className="admin-loading">Checking your AdSense wallet...</div>
      ) : wallet?.status === "setup_required" ? (
        <section className="admin-panel wallet-setup">
          <div className="wallet-title-icon"><Wallet size={23} /></div>
          <span className="eyebrow">REAL AD REVENUE · READ-ONLY CONNECTION</span>
          <h2>Connect your AdSense account</h2>
          <p>Once connected, this wallet will show the unpaid earnings and payment history reported by Google. It won’t estimate or invent amounts.</p>
          <div className="wallet-steps">
            <strong>One-time server setup</strong>
            <ol>
              <li>Enable the <a href="https://console.cloud.google.com/apis/library/adsense.googleapis.com" target="_blank" rel="noopener noreferrer">AdSense Management API</a> in your Google Cloud project.</li>
              <li>Create a Google OAuth web client and add the exact callback URL below to its authorized redirect URIs.</li>
              <li>Put the OAuth client ID and secret in the server’s <code>.env</code> as <code>ADSENSE_OAUTH_CLIENT_ID</code> and <code>ADSENSE_OAUTH_CLIENT_SECRET</code>.</li>
              <li>Set <code>ADSENSE_OAUTH_REDIRECT_URI</code> to the callback URL and restart the API.</li>
            </ol>
            <code className="wallet-callback">http://localhost:4000/api/admin/adsense/callback</code>
            <a className="wallet-doc-link" href="https://developers.google.com/adsense/management/getting_started" target="_blank" rel="noopener noreferrer">AdSense API setup guide <ExternalLink size={14} /></a>
          </div>
          <p className="wallet-security-note"><LockKeyhole size={15} /> Google authorization tokens are stored encrypted on the server. Never paste OAuth secrets into chat or public code.</p>
        </section>
      ) : wallet?.status === "not_connected" ? (
        <section className="wallet-connect-card">
          <div className="wallet-title-icon"><Wallet size={23} /></div>
          <span className="eyebrow">YOUR AD EARNINGS</span>
          <h2>Connect your Google AdSense</h2>
          <p>Authorize read-only access to see the unpaid balance and recent payments from your AdSense payments account.</p>
          {connectionFailed && <div className="form-error">Connection was cancelled or Google could not authorize this app. You can try again.</div>}
          <button className="button-primary" onClick={connectAdsense} disabled={connecting}>
            {connecting ? "Opening Google..." : "Connect AdSense"} <ArrowUpRight size={16} />
          </button>
        </section>
      ) : wallet?.status === "choose_account" ? (
        <section className="admin-panel wallet-setup">
          <div className="wallet-title-icon"><Wallet size={23} /></div>
          <span className="eyebrow">GOOGLE ACCOUNT CONNECTED</span>
          <h2>Choose your AdSense account</h2>
          <p>{wallet.warning || "Select the publisher account whose payments you want to view."}</p>
          {wallet.accounts?.length ? (
            <div className="wallet-account-picker">
              <label htmlFor="adsense-account">AdSense payments account</label>
              <select id="adsense-account" value={selectedAccount} onChange={(event) => setSelectedAccount(event.target.value)}>
                {wallet.accounts.map((account) => <option key={account.name} value={account.name}>{account.displayName || account.name} · {account.state}</option>)}
              </select>
              <button className="button-primary" onClick={saveAccount} disabled={!selectedAccount || savingAccount}>
                {savingAccount ? "Saving..." : "Use this account"} <Check size={16} />
              </button>
            </div>
          ) : <p>No AdSense accounts were found for this Google login.</p>}
        </section>
      ) : wallet?.status === "connected" ? (
        <>
          <section className="wallet-balance-card">
            <div className="wallet-balance-heading">
              <span className="wallet-title-icon"><Wallet size={22} /></span>
              <span><span className="eyebrow">GOOGLE ADSENSE</span><strong>{wallet.account.displayName || wallet.account.name}</strong></span>
              <button className="wallet-refresh" onClick={loadWallet} disabled={loading} aria-label="Refresh AdSense balance"><RefreshCw size={17} className={loading ? "is-spinning" : ""} /></button>
            </div>
            <span className="wallet-balance-label">Unpaid balance reported by Google</span>
            <strong className="wallet-balance-amount">{wallet.unpaidPayment?.amount || "No unpaid balance reported"}</strong>
            <span className="wallet-updated">Last checked {new Date(wallet.refreshedAt).toLocaleString()}</span>
          </section>
          <div className="wallet-provider-note">
            <BadgeCheck size={18} />
            <p><strong>Payouts are handled by Google.</strong> This wallet is view-only; Venukart cannot transfer these funds. Google pays according to your account’s payment threshold, schedule, and payment settings.</p>
            <a href="https://www.google.com/adsense/" target="_blank" rel="noopener noreferrer">Manage payments <ArrowUpRight size={15} /></a>
          </div>
          <section className="admin-panel wallet-history">
            <div className="panel-title"><div><span className="eyebrow">FROM YOUR ADSENSE ACCOUNT</span><h2>Recent payments</h2></div></div>
            {wallet.paidPayments.length ? (
              <div className="wallet-payment-list">
                {wallet.paidPayments.map((payment) => (
                  <div className="wallet-payment-row" key={`${payment.date?.year}-${payment.date?.month}-${payment.date?.day}-${payment.amount}`}>
                    <span className="wallet-payment-icon"><Check size={16} /></span>
                    <span><strong>Payment sent</strong><small>{payment.date ? new Date(payment.date.year, payment.date.month - 1, payment.date.day).toLocaleDateString() : "Date not provided"}</small></span>
                    <strong className="wallet-payment-amount">{payment.amount}</strong>
                  </div>
                ))}
              </div>
            ) : <div className="empty-admin"><Wallet size={21} /><p>No completed AdSense payments were returned for this account yet.</p></div>}
          </section>
        </>
      ) : null}
      <div className="admin-footnote"><span><LockKeyhole size={15} /> Read-only</span> Earnings and payment records are retrieved directly from the selected AdSense account.</div>
    </div>
  );
}

function AdminDashboard({ email, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editorProduct, setEditorProduct] = useState(null);
  const [section, setSection] = useState(() => window.location.hash === "#wallet" ? "Wallet" : "Overview");
  const token = localStorage.getItem("venukart-admin-token");

  async function loadDashboard() {
    try {
      const result = await api("/api/admin/summary", { headers: { Authorization: `Bearer ${token}` } });
      setData(result);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.message.includes("session")) onLogout();
    }
  }
  useEffect(() => {
    loadDashboard();
    const interval = window.setInterval(loadDashboard, 30000);
    return () => window.clearInterval(interval);
  }, []);

  async function saveProduct(product) {
    const editing = editorProduct.id;
    await api(editing ? `/api/admin/products/${editing}` : "/api/admin/products", {
      method: editing ? "PUT" : "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: product,
    });
    setEditorProduct(null);
    await loadDashboard();
  }
  async function deleteProduct(product) {
    if (!window.confirm(`Delete "${product.title}" from the shop? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/products/${product.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  async function markRead(id) {
    try {
      await api(`/api/admin/notifications/${id}/read`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const totals = data?.totals || {};
  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <a className="brand admin-brand" href="/"><img src="/images/venukart-logo.jpg" alt="" /><span>venu<span className="brand-k">k</span>art</span></a>
        <div className="sidebar-label">YOUR SPACE</div>
        <nav className="admin-nav">
          {[["Overview", <Sparkles size={17} />], ["Products", <ShoppingBag size={17} />], ["Notifications", <Bell size={17} />], ["Wallet", <Wallet size={17} />]].map(([item, icon]) => (
            <button key={item} onClick={() => setSection(item)} className={section === item ? "selected" : ""}>{icon}{item}{item === "Notifications" && totals.unread > 0 && <span className="nav-count">{totals.unread}</span>}</button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="admin-user"><span>{email?.charAt(0).toUpperCase() || "V"}</span><div><strong>Venukart admin</strong><small>{email}</small></div></div>
          <button className="signout-button" onClick={onLogout}>Sign out <ArrowUpRight size={14} /></button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar"><div><span className="admin-date">YOUR SHOP, AT A GLANCE</span><h1>{section === "Overview" ? "A lovely little overview." : section}</h1></div><a href="/" className="view-shop-link">Visit your shop <ArrowUpRight size={15} /></a></header>
        {error && <div className="inline-error" role="alert">{error}</div>}
        {!data ? <div className="admin-loading">Gathering your little insights...</div> : (
          <>
            {(section === "Overview" || section === "Notifications") && (
              <div className="stats-grid">
                {[
                  { label: "Product views", value: totals.views, note: "Product cards seen", icon: <Search size={18} />, tone: "mint" },
                  { label: "Community likes", value: totals.likes, note: "A little love received", icon: <Heart size={18} />, tone: "pink" },
                  { label: "Shop visits", value: totals.clicks, note: "Clicked through to a shop", icon: <ArrowUpRight size={18} />, tone: "peach" },
                  { label: "Your finds", value: totals.products, note: "Active in your storefront", icon: <ShoppingBag size={18} />, tone: "lavender" },
                ].map((stat) => <div className="stat-card" key={stat.label}><div className={`stat-icon ${stat.tone}`}>{stat.icon}</div><span>{stat.label}</span><strong>{Number(stat.value || 0).toLocaleString()}</strong><small>{stat.note}</small></div>)}
              </div>
            )}
            {section === "Overview" && (
              <section className="admin-panel">
                <div className="panel-title"><div><span className="eyebrow">THE COMMUNITY IS TALKING</span><h2>Recent little moments</h2></div><button className="text-link" onClick={() => setSection("Notifications")}>All notifications <ArrowRight size={16} /></button></div>
                {data.notifications.length ? <div className="notification-list">{data.notifications.slice(0, 5).map((notification) => <NotificationRow key={notification.id} notification={notification} onRead={markRead} />)}</div> : <div className="empty-admin"><Bell size={21} /><p>No likes just yet. Your next favourite find is waiting to be shared.</p></div>}
              </section>
            )}
            {section === "Notifications" && (
              <section className="admin-panel">
                <div className="panel-title"><div><span className="eyebrow">YOUR COMMUNITY</span><h2>Product love & updates</h2></div></div>
                {data.notifications.length ? <div className="notification-list">{data.notifications.map((notification) => <NotificationRow key={notification.id} notification={notification} onRead={markRead} />)}</div> : <div className="empty-admin"><Bell size={21} /><p>When someone likes a product, you’ll see it here.</p></div>}
              </section>
            )}
            {section === "Wallet" && <AdminWallet token={token} />}
            {(section === "Overview" || section === "Products") && (
              <section className="admin-panel products-admin-panel">
                <div className="panel-title"><div><span className="eyebrow">YOUR CURATED EDIT</span><h2>Product performance</h2></div><button className="button-primary add-product-button" onClick={() => setEditorProduct({ ...blankProduct })}>+ Add a find</button></div>
                <div className="table-scroll">
                  <table className="products-table">
                    <thead><tr><th>PRODUCT</th><th>VIEWS</th><th>LIKES</th><th>SHOP CLICKS</th><th>STATUS</th><th></th></tr></thead>
                    <tbody>{data.products.map((product) => (
                      <tr key={product.id}>
                        <td><div className="table-product"><img src={product.image_url} alt="" /><div><strong>{product.title}</strong><span>{product.category} · {formatPrice(product.price)} · {formatRating(product.rating)} ★</span></div></div></td>
                        <td>{Number(product.views).toLocaleString()}</td><td><span className="like-count"><Heart size={14} /> {Number(product.likes).toLocaleString()}</span></td><td>{Number(product.clicks).toLocaleString()}</td>
                        <td><span className={product.active ? "status-live" : "status-draft"}><i />{product.active ? "Live" : "Hidden"}</span></td>
                        <td><div className="table-actions"><button onClick={() => setEditorProduct(product)}>Edit</button><button onClick={() => deleteProduct(product)} aria-label={`Delete ${product.title}`}>Delete</button></div></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
        <div className="admin-footnote"><span><BadgeCheck size={16} /> A little note</span> Views count once per visitor, per product, each day. Likes are unique per visitor.</div>
      </main>
      {editorProduct && <ProductEditor product={editorProduct} onClose={() => setEditorProduct(null)} onSave={saveProduct} />}
    </div>
  );
}

function NotificationRow({ notification, onRead }) {
  return (
    <div className={notification.is_read ? "notification-row read" : "notification-row"}>
      <span className="notification-icon"><Heart size={17} fill="currentColor" /></span>
      <div className="notification-copy"><strong>{notification.message}</strong><span>{notification.product_title} · {new Date(`${notification.created_at.replace(" ", "T")}Z`).toLocaleString()}</span></div>
      {!notification.is_read ? <button onClick={() => onRead(notification.id)}>Mark as read</button> : <Check size={16} className="read-check" />}
    </div>
  );
}

function AdminApp() {
  const [email, setEmail] = useState(() => localStorage.getItem("venukart-admin-email") || "");
  const token = localStorage.getItem("venukart-admin-token");
  function logout() {
    localStorage.removeItem("venukart-admin-token");
    localStorage.removeItem("venukart-admin-email");
    setEmail("");
  }
  function login(adminEmail) {
    localStorage.setItem("venukart-admin-email", adminEmail);
    setEmail(adminEmail);
  }
  return email && token ? <AdminDashboard email={email} onLogout={logout} /> : <><Header isAdmin /><AdminLogin onLogin={login} /></>;
}

export default function App() {
  return window.location.pathname.replace(/\/+$/, "") === "/admin" ? <AdminApp /> : <Storefront />;
}
