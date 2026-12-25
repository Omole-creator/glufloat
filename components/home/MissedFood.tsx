import Image from "next/image";
import Reveal from "@/components/Reveal";

/**
 * The founder's question (words approved 2026-12-25) beside the woman from his
 * home1.png, cut out of her brown wall so she stands in our own blue and rises
 * out of the top of the panel. The words are never laid over her. "May",
 * because some foods are still best skipped.
 */
export default function MissedFood() {
  return (
    <Reveal className="mt-24 sm:mt-32">
      <div className="relative">
        <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[32px] bg-gradient-to-br from-brand-deep via-brand to-brand-bright">
          <div className="absolute -bottom-1/3 right-0 aspect-square h-[150%] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.32),transparent_62%)] md:right-[2%]" />
        </div>
        <div className="relative grid md:min-h-[22rem] md:grid-cols-[1.15fr_1fr] lg:min-h-[26rem]">
          <div className="flex flex-col justify-center px-6 pt-11 text-center md:py-14 md:pl-10 md:pr-0 md:text-left lg:pl-16">
            <h3 className="text-balance font-display text-[1.75rem] font-bold leading-[1.15] tracking-tight text-white lg:text-[2.75rem]">
              Which food did you stop eating because of diabetes, and still miss?
            </h3>
            <p className="mt-4 text-pretty text-lg leading-relaxed text-white/85 md:max-w-md lg:mt-6 lg:text-xl">
              You may not have to give it up. Glufloat shows you how to eat it the right way.
            </p>
          </div>
          {/* Cropped at the panel's foot; taller than the panel, so her head clears its top. */}
          <div className="relative mt-7 h-72 overflow-hidden rounded-b-[32px] md:mt-0 md:h-auto md:overflow-visible">
            <div className="absolute inset-x-0 bottom-0 top-0 overflow-hidden rounded-br-[32px] md:-top-14 lg:-top-20">
              <Image
                src="/img/coat-smile-cutout.webp"
                alt="A smiling woman in a white coat"
                width={833}
                height={1100}
                sizes="(max-width: 768px) 320px, 460px"
                className="absolute left-1/2 top-0 h-auto w-[19rem] max-w-none -translate-x-1/2 md:w-[20rem] lg:w-[27rem]"
              />
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}
