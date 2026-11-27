
import {
  createContext,
  useContext,
  useEffect,
  useState
} from "react";

const defaults = {
  brand_name: "Al Wafd",
  brand_logo: null,
  primary_color: null,
  secondary_color: null,
  portal_favicon: null,
  currency: null,
  support_email: null,
  support_phone: null,
  support_whatsapp: null
};

const BrandingContext = createContext(defaults);

export function useBranding() {
  return useContext(BrandingContext);
}

export function BrandingProvider({ children }) {

  const [branding, setBranding] = useState(defaults);

  useEffect(() => {

    const controller = new AbortController();

    async function loadBranding() {

      try {

        const response = await fetch(
          "/api/method/al_wafd.api.portal_config.get_portal_config",
          {
            credentials: "same-origin",
            signal: controller.signal
          }
        );

        if (!response.ok) return;

        const data = await response.json();

        if (!data.message) return;

        setBranding({
          ...defaults,
          ...data.message
        });

      } catch (error) {

        if (error.name !== "AbortError") {
          console.warn("Portal branding unavailable.");
        }

      }

    }

    loadBranding();

    return () => controller.abort();

  }, []);

  useEffect(() => {

    document.title = branding.brand_name || "Al Wafd";

    const root = document.documentElement;

    for (const [key, value] of [
      ["--al-wafd-primary", branding.primary_color],
      ["--al-wafd-secondary", branding.secondary_color]
    ]) {
      if (value && /^#[0-9a-fA-F]{6}$/.test(value)) {
        root.style.setProperty(key, value);
      } else {
        root.style.removeProperty(key);
      }
    }

    if (branding.portal_favicon?.startsWith("/files/")) {

      let icon = document.querySelector("link[rel='icon']");

      if (!icon) {
        icon = document.createElement("link");
        icon.rel = "icon";
        document.head.appendChild(icon);
      }

      icon.href = branding.portal_favicon;

    }

  }, [branding]);

  return (
    <BrandingContext.Provider value={branding}>
      {children}
    </BrandingContext.Provider>
  );

}

export function BrandName({ uppercase = false }) {

  const { brand_name } = useBranding();

  return uppercase
    ? brand_name.toUpperCase()
    : brand_name;

}

export function BrandLogo({ fallback = null }) {

  const { brand_logo, brand_name } = useBranding();

  if (!brand_logo?.startsWith("/files/")) {
    return fallback;
  }

  return (
    <img
      src={brand_logo}
      alt={brand_name}
      style={{
        maxHeight: "40px",
        maxWidth: "140px",
        objectFit: "contain"
      }}
    />
  );

}
