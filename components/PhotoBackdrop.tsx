import { getImageProps } from "next/image";

/**
 * A photo as the whole background of a screen (founder, 2026-12-24), with
 * Glufloat's deep blue fading in under it. The parent must be `relative` with
 * the same blue behind. A phone gets its own crop, so her face AND her
 * white coat show above the card (founder: the card must never cover the coat). Both are free Unsplash photos (TPT4pevJEmQ, Z7TAIOQgjWA) of models:
 * never caption them as our doctor or dietitian.
 */
export default function PhotoBackdrop({ photo, band = false }: {
  photo: "signup" | "plan";
  /** The photo stays across the top at every width, with the card under her coat (My plan, inside the app). */
  band?: boolean;
}) {
  const common = { alt: "", sizes: "100vw", priority: true } as const;
  const { props: wide } = getImageProps({ ...common, src: `/img/bg-${photo}-wide.jpg`, width: 1920, height: 1200 });
  const { props: phone } = getImageProps({ ...common, src: photo === "signup" ? "/img/bg-signup-coat.jpg" : "/img/bg-plan-phone.jpg", width: 900, height: photo === "signup" ? 954 : 984 });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <picture>
        <source media="(min-width: 640px)" srcSet={wide.srcSet} sizes="100vw" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          {...phone}
          alt=""
          className={`absolute inset-x-0 top-0 h-auto w-full [mask-image:linear-gradient(to_bottom,#000_78%,transparent)] ${
            band ? "" : "lg:h-full lg:object-cover lg:object-top lg:[mask-image:none]"
          }`}
        />
      </picture>
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0b2e5c]/80 to-transparent" />
    </div>
  );
}
