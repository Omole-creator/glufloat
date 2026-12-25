import { getImageProps } from "next/image";

/**
 * The founder's photo (2026-12-24, "plans page.png") as the whole background
 * of sign-up, log-in and every plan screen. Made by scripts/coat-photos.mjs: a
 * tall crop for phones and a wide one, on our own brand blue (founder,
 * 2026-12-25: not the brown wall), with empty blue on the left for the
 * form, from 1024px up. The parent must be `relative`; the photo fades into
 * the parent's own colour. She is never captioned as our doctor or dietitian.
 *
 * `--coat-w` (optional, set by the parent) makes the phone photo wider than
 * the screen on a tall phone, so there is less empty space under it.
 */
export default function PhotoBackdrop({ band = false }: {
  /** The photo stays across the top at every width, with the card under her face (My plan, inside the app). */
  band?: boolean;
}) {
  const common = { alt: "", sizes: "100vw", priority: true } as const;
  const { props: wide } = getImageProps({ ...common, src: "/img/bg-blue-coat-wide.jpg", width: 1920, height: 1200 });
  const { props: phone } = getImageProps({ ...common, src: "/img/bg-blue-coat-phone.jpg", width: 900, height: 1245 });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <picture>
        {!band && <source media="(min-width: 1024px)" srcSet={wide.srcSet} sizes="100vw" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          {...phone}
          alt=""
          className={`absolute left-1/2 top-0 h-auto w-[var(--coat-w,100%)] max-w-none -translate-x-1/2 [mask-image:linear-gradient(to_bottom,#000_78%,transparent)] ${
            band ? "" : "lg:h-full lg:w-full lg:object-cover lg:object-top lg:[mask-image:none]"
          }`}
        />
      </picture>
    </div>
  );
}
