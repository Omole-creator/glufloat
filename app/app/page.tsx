"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { ChevronRight,
  Bell,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Gift,
  KeyRound,
  ListChecks,
  Clock,
  Menu,
  Search,
  Star,
  Trophy,
  Stethoscope,
  Target,
  UserRound,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import FeedbackPopup from "@/components/FeedbackPopup";
import ToastHost from "@/components/Toast";
import MeasureGuide from "@/components/MeasureGuide";
import SearchPanel from "@/components/SearchPanel";
import MealBuilder from "@/components/MealBuilder";
import VarietyNudge from "@/components/VarietyNudge";
import MonthReport from "@/components/MonthReport";
import TodaysMeal from "@/components/TodaysMeal";
import DashboardSnapshot from "@/components/DashboardSnapshot";
import SugarCard from "@/components/SugarCard";
import Placard from "@/components/Placard";
import MoreAboutYou from "@/components/MoreAboutYou";
import { REWARD_NAIRA } from "@/lib/points";
import SugarTargetsAsk from "@/components/SugarTargetsAsk";
import SugarTargetsForm from "@/components/SugarTargetsForm";
import WeeklyGoal from "@/components/WeeklyGoal";
import MyProgress from "@/components/rewards/MyProgress";
import Celebration from "@/components/rewards/Celebration";
import { useRewards, useRewardsSync } from "@/lib/rewardsStore";
import MealTestDue from "@/components/MealTestDue";
import InviteFriends from "@/components/InviteFriends";
import MoreSheet from "@/components/more/MoreSheet";
import MealReminders from "@/components/more/MealReminders";
import ChangePassword from "@/components/more/ChangePassword";
import { useInviteAttach } from "@/lib/useInviteAttach";
import CreatorCodeToday from "@/components/creator/CreatorCodeToday";
import CodeBox from "@/components/creator/CodeBox";
import UpgradeNudge from "@/components/UpgradeNudge";
import { addCode, payWithCode, useCreator } from "@/lib/creatorClient";
import { giftOwner } from "@/lib/friendGift";
import WeighInReminder from "@/components/WeighInReminder";
import MedicineNamePrompt from "@/components/MedicineNamePrompt";
import NutAllergyPrompt from "@/components/NutAllergyPrompt";
import CollapsibleCard from "@/components/CollapsibleCard";
import DashboardBottomNav, { type DashboardTabDef } from "@/components/DashboardBottomNav";
import DashboardLeftNav from "@/components/DashboardLeftNav";
import DietitianNote from "@/components/DietitianNote";
import EmrSharePrompt from "@/components/EmrSharePrompt";
import PatientChat from "@/components/chat/PatientChat";
import { useChatUnread } from "@/lib/useChatUnread";
import PersonalizationSettings from "@/components/PersonalizationSettings";
import { PAYSTACK_URLS, PAYSTACK_YEARLY_URLS, YEARLY_ENABLED, pendingReference, clearPendingReference } from "@/lib/access";
import BillingToggle from "@/components/BillingToggle";
import PayDietitian from "@/components/PayDietitian";
import { naira } from "@/lib/patientPays";
import { nairaLabel, TIER_AMOUNTS, TIER_YEARLY_AMOUNTS } from "@/lib/pricing";
import { TIER_LABEL } from "@/lib/pricing";
import {
  canUseGoalPersonalization,
  canUseDietitianChat,
  signOut as signOutOfAccount,
  type Access,
  type DoctorLink,
  type Tier,
} from "@/lib/account";
import { trackAppOpen, trackInstalledOpen } from "@/lib/usage";
import { ensurePush } from "@/lib/push";
import { accessOnce, clearAccessCache } from "@/lib/useAccess";
import { checkBackMessage, localDayKey, type NamedMeal } from "@/lib/mealtime";
import { readPlanned } from "@/lib/plannedMeals";
import PlannedMeals from "@/components/PlannedMeals";
import { ADD_READING_FOR } from "@/lib/glucoseLog";
import { readPersonalizationProfile } from "@/lib/personalizationProfile";
import type { Food } from "@/lib/types";
import PhotoBackdrop from "@/components/PhotoBackdrop";
import { getFood } from "@/lib/search";
import { BLOG_FOOD_KEY } from "@/lib/blogMeals";

type DashboardTabId =
  | "todaysmeal"
  | "planned"
  | "personalize"
  | "search"
  | "meal"
  | "report"
  | "targets"
  | "dietitian"
  | "invite"
  | "reminders"
  | "plan"
  | "password";

/**
 * Where each section lives on a phone (founder, 2026-12-02): the bottom bar
 * holds what is used every day (Today, My details, Search, Chat) and "More"
 * holds the rest. A computer's left menu shows every section.
 */
// Founder, 2026-12-18: "Planned meals" joins the bar after Today, and Chat
// moves into More (its unread dot shows on "More").
const IN_MORE: ReadonlySet<DashboardTabId> = new Set(["meal", "report", "targets", "dietitian", "invite", "reminders", "plan", "password"]);
// With the rewards on (founder, 2026-12-24): Today, Planned, Search, Invite,
// More. "My details" moves into More and Invite comes out of it.
const IN_MORE_REWARDS: ReadonlySet<DashboardTabId> = new Set(["personalize", "meal", "report", "targets", "dietitian", "reminders", "plan", "password"]);

/**
 * How many separate visits this device has made to /app. The "My details"
 * hint waits for the second one: a first visit should land straight on today's meal.
 */
const VISITS_KEY = "gf_app_visits";
/** Set for the length of one browser session, so a reload is not a new visit. */
const VISIT_COUNTED_KEY = "gf_visit_counted";
/** Whether this device has already seen the "My details" landing hint. */
const FIT_ME_HINT_KEY = "gf_fitme_hint_seen";
const DEFAULT_TAB: DashboardTabId = "todaysmeal";

/**
 * Order matters here (founder request, 2026-08-30): "Today's meal" leads,
 * since landing on the dashboard should open straight onto the answer the
 * person came for — the calorie/month snapshot, the blue meal card, the
 * green extras card, and the sugar-test button all live inside THIS one
 * tab now (`activeTab === "todaysmeal"` further down), not in an
 * always-visible zone outside the tab system. "Chat with dietitian" is its
 * own tab with its own icon — never folded into "Doctor's report", even
 * though both are medical-adjacent — and is filtered out below for anyone
 * who is not entitled (`canUseDietitianChat`). **"My progress" was removed
 * entirely 2026-08-29** (founder instruction) — its content (HabitStreak,
 * PushOptIn, WhatsAppChannelCard) is no longer mounted in `/app`.
 */
const ALL_DASHBOARD_TABS: (DashboardTabDef & { id: DashboardTabId })[] = [
  {
    id: "todaysmeal",
    label: "Today's meal",
    shortLabel: "Today",
    icon: <UtensilsCrossed className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "planned",
    label: "Planned meals",
    shortLabel: "Planned",
    icon: <CalendarCheck className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "personalize",
    // Was "Make it fit me" / "Fit me", which said nothing about what is
    // inside (UX review, 2026-10-07).
    label: "My details",
    shortLabel: "My details",
    icon: <UserRound className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "search",
    label: "Search any food",
    shortLabel: "Search",
    icon: <Search className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "meal",
    // Was "Build a meal" / "Build". People come here to check a plate.
    label: "Check a meal",
    shortLabel: "Check meal",
    icon: <ListChecks className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "report",
    label: "Doctor's report",
    shortLabel: "Report",
    icon: <ClipboardList className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "targets",
    label: "Blood sugar targets",
    shortLabel: "Targets",
    icon: <Target className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "dietitian",
    label: "Chat with dietitian",
    shortLabel: "Chat",
    icon: <Stethoscope className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "invite",
    label: "Invite friends",
    shortLabel: "Invite",
    icon: <Gift className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "reminders",
    label: "Meal reminders",
    shortLabel: "Reminders",
    icon: <Bell className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "plan",
    label: "My paid plan",
    shortLabel: "Paid plan",
    icon: <CreditCard className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
  {
    id: "password",
    label: "Change password",
    shortLabel: "Password",
    icon: <KeyRound className="h-4.5 w-4.5" strokeWidth={2.2} />,
  },
];

/**
 * The patient's own programme with their dietitian or hospital, counting down
 * from the day they joined or last paid (patient-paid-schema.sql). Shown only
 * when there is a date. Never says money: the patient pays them, not Glufloat.
 */
function programmeLine(h: { name: string; paidUntil: string | null }): string | null {
  if (!h.paidUntil) return null;
  const days = Math.ceil((new Date(h.paidUntil).getTime() - Date.now()) / 86400000);
  if (days > 0) return `Your programme: ${days} ${days === 1 ? "day" : "days"} left.`;
  return `Your programme time is up. Please speak to ${h.name} to keep going.`;
}

export default function AppPage() {
  const router = useRouter();
  const [access, setAccess] = useState<Access | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  // Their Glufloat doctor, if they joined one (never changes access).
  const [doctor, setDoctor] = useState<DoctorLink | null>(null);
  // Monthly or yearly on the plan picker. Until they tap, a lapsed yearly
  // member sees yearly first, everyone else monthly.
  const [payYearlyChoice, setPayYearly] = useState<boolean | null>(null);
  // Seeds let one part of the app hand a food to another: a recent chip opens in
  // search, and a suggested or single food starts a meal in the builder.
  const [seedSearch, setSeedSearch] = useState<Food | null>(null);
  const [seedMeal, setSeedMeal] = useState<Food[] | null>(null);
  /**
   * The dashboard's one active tab. Generalizes the old openCard ("check" |
   * "doctor" | null) + tab ("search" | "meal") pair into a single value
   * covering all 5 sections. There is always exactly one active tab (no
   * "nothing open" state) so the dashboard never shows a blank panel.
   */
  const [activeTab, setActiveTabState] = useState<DashboardTabId>(DEFAULT_TAB);
  // A reply in the in-app chat they have not opened yet: the red dot on Chat.
  const chatUnread = useChatUnread(!!access && canUseDietitianChat(access));
  // Ties a newly invited account to its inviter on first open (lib/useInviteAttach.ts).
  useInviteAttach(!!access && (access.status === "trial" || access.status === "subscribed"));
  // The "More" list on a phone.
  const [moreOpen, setMoreOpen] = useState(false);
  // A creator's code (glufloat.com/faith): ties the account on first open,
  // and says whether the next payment is 20% off (lib/creatorClient.ts).
  const creator = useCreator(!!access && (access.status === "trial" || access.status === "subscribed" || access.status === "expired"));
  // A Glufloat doctor's patient is offered Premium only (founder, 2026-11-16),
  // EXCEPT somebody a creator brought: that is a separate deal, and they keep
  // every plan (founder, same day). The server rule is in /api/creator/pay.
  const premiumOnly = !!doctor && !creator?.code;
  const [codePayErr, setCodePayErr] = useState("");
  // The "Pay now" sheet for somebody on the free week (founder, 2026-11-20).
  const [showPayNow, setShowPayNow] = useState(false);
  // A one-time landing hint pointing at the bottom nav's "Fit me" icon, so a
  // first-time visitor knows where their daily calorie setup lives. Shown
  // once per device (gf_fitme_hint_seen), dismissed by its own close button
  // or by tapping "Fit me" itself.
  const [showFitMeHint, setShowFitMeHint] = useState(false);
  /** Counts taps on "Answer now": My details opens on its medicine question. */
  const [moreQuestions, setMoreQuestions] = useState(0);
  const dismissFitMeHint = () => {
    setShowFitMeHint(false);
    try {
      localStorage.setItem(FIT_ME_HINT_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  // The app ALWAYS opens on Today (UX review, 2026-10-07). It used to reopen
  // on whichever tab was used last, so somebody who looked at the report
  // yesterday came back to it today and thought their meal had gone.
  // "Today's meals | My progress" on Today. Anything that opens a section opens
  // the meals side, so a form or a reminder is never hidden behind My progress.
  const rewards = useRewards();
  useRewardsSync(!!access && (access.status === "trial" || access.status === "subscribed"));
  const [progress, setProgress] = useState(false);
  const setActiveTab = (id: DashboardTabId) => {
    setActiveTabState(id);
    setProgress(false);
  };

  // Every tab's content now lives in the one `#dashboard-panel` container —
  // there is no longer a separate always-visible zone or a special-cased
  // "personalize renders above it" panel, so a single scroll target works
  // for every tab.
  const scrollToPanel = () => {
    setTimeout(() => {
      document.getElementById("dashboard-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };
  const scrollToId = (id: string) => {
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };
  const selectTab = (id: string) => {
    if (id === "more") {
      setMoreOpen(true);
      return;
    }
    setMoreOpen(false);
    const tab = id as DashboardTabId;
    setActiveTab(tab);
    scrollToPanel();
    if (tab === "personalize") dismissFitMeHint();
  };
  // Where "Save" in "Make it fit me" sends the person afterward, so they are
  // never left wondering whether it saved — the toast already confirms it,
  // and landing back on today's meal is the second, unmissable confirmation.
  // Must switch tabs first: TodaysMeal now lives inside the "todaysmeal" tab,
  // so scrolling to it while "personalize" is still active would target a
  // CSS-hidden element with no layout box.
  const scrollToMeal = () => {
    setActiveTab("todaysmeal");
    scrollToId("todays-meal");
  };
  // Sugar targets just saved: Today, at the top, where this week's goal now is.
  const goalToTop = () => {
    setActiveTab("todaysmeal");
    scrollToPanel();
  };
  const openInSearch = (food: Food) => {
    setSeedSearch(food);
    setActiveTab("search");
    scrollToPanel();
  };
  const buildMeal = (foods: Food[]) => {
    // New array each time so the builder treats it as a fresh seed to load.
    setSeedMeal([...foods]);
    setActiveTab("meal");
    scrollToPanel();
  };

  // A meal-time reminder opens /app?meal=lunch: Today, on that meal's tab.
  const [openMeal, setOpenMeal] = useState<NamedMeal | null>(null);
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const m = url.searchParams.get("meal");
      if (m !== "breakfast" && m !== "lunch" && m !== "dinner") return;
      setOpenMeal(m);
      // A chosen meal opens on Planned meals, where its "Eating now?" line is.
      setActiveTab("todaysmeal");
      scrollToId("todays-meal");
      void readPlanned(localDayKey()).then((list) => {
        if (list.some((r) => r.meal === m)) {
          setActiveTab("planned");
          scrollToPanel();
        }
      });
      url.searchParams.delete("meal");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The 2-hour reminder opens /app?mealtest=1 (app/api/push/meal-test). Land
  // on the home tab, where the check is, whatever tab was open last time.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("mealtest") !== "1") return;
      setActiveTab("todaysmeal");
      scrollToId("meal-test");
      url.searchParams.delete("mealtest");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "Fill in My details" email opens /app?details=1 (lib/memberEmails.ts).
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("details") !== "1") return;
      setActiveTab("personalize");
      scrollToPanel();
      url.searchParams.delete("details");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The friend emails open /app?invite=1 (lib/memberEmails.ts).
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("invite") !== "1") return;
      setActiveTab("invite");
      scrollToPanel();
      url.searchParams.delete("invite");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A chat alert opens /app?chat=1 (lib/chatServer.ts): land on the chat, once
  // access is known (the tab only exists for someone who has a chat).
  useEffect(() => {
    if (!access) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("chat") !== "1") return;
      if (canUseDietitianChat(access)) {
        setActiveTab("dietitian");
        scrollToPanel();
      }
      url.searchParams.delete("chat");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access]);

  // A reader who tapped "Show me the meals" in a blog post (lib/blogMeals.ts)
  // lands on Search with that food open, once, as soon as they can use the app.
  useEffect(() => {
    if (!access || (access.status !== "trial" && access.status !== "subscribed")) return;
    try {
      const id = localStorage.getItem(BLOG_FOOD_KEY);
      if (!id) return;
      localStorage.removeItem(BLOG_FOOD_KEY);
      const food = getFood(id);
      if (food) openInSearch(food);
    } catch {
      /* nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access]);

  // The doctor's report tab asks LogReading to open for a specific meal via
  // this window event. LogReading now lives inside the "todaysmeal" tab
  // (not an always-visible zone any more), so opening it while "report" is
  // active would open a form nobody can see — switch tabs first, then
  // scroll to it, so the opened form actually lands on screen.
  useEffect(() => {
    function onAskReading() {
      setActiveTab("todaysmeal");
      scrollToId("log-reading");
    }
    window.addEventListener(ADD_READING_FOR, onAskReading);
    return () => window.removeEventListener(ADD_READING_FOR, onAskReading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    /**
     * A transfer or USSD payment can land minutes after the buyer left the
     * checkout. If this device is still holding an unsettled reference, try to
     * claim it once more before deciding what they may see. This is what saves
     * the buyer who paid by transfer under a different email than they signed up
     * with: the webhook would never match them, but the claim matches the
     * session. Costs one request, and only when a reference is actually pending.
     */
    async function settlePendingPayment() {
      const reference = pendingReference();
      if (!reference) return;
      const res = await fetch("/api/paystack/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      }).catch(() => null);
      // 200 linked it, 402 means Paystack called it failed. Either way we are
      // done with this reference. A 202 means still settling: keep it for later.
      if (res && (res.ok || res.status === 402)) clearPendingReference();
    }

    (async () => {
      await settlePendingPayment();
      // Always a fresh read here: somebody may arrive straight from starting a
      // trial (/trial), paying (/unlock) or joining a hospital, and an answer
      // cached on the page before would send them back. The menu bar on this
      // page only mounts once this answers, and reuses it (lib/useAccess.ts),
      // so opening the app still asks the account once, not twice.
      clearAccessCache();
      const { access, email, doctor } = await accessOnce();
      setEmail(email);
      setDoctor(doctor ?? null);
      if (access.status === "anon") {
        router.replace("/signin");
      } else if (access.status === "new") {
        router.replace("/trial");
      } else {
        setAccess(access);
        // A real open, by somebody who got in. Counted at most once every half
        // hour, so a reload is not a second visit.
        trackAppOpen();
        trackInstalledOpen();
        // A phone that already allowed reminders is checked and repaired quietly.
        void ensurePush();
        // The calorie-setup hint only means anything for someone who can
        // actually use "Fit me" for that (Plus/Dietitian, or a trial
        // previewing it), and only until they have seen it once.
        let visits = 1;
        try {
          visits = Number(localStorage.getItem(VISITS_KEY) || "0");
          if (!sessionStorage.getItem(VISIT_COUNTED_KEY)) {
            visits += 1;
            localStorage.setItem(VISITS_KEY, String(visits));
            sessionStorage.setItem(VISIT_COUNTED_KEY, "1");
          }
        } catch {
          /* storage blocked: treat it as a first visit and show nothing */
        }
        // Not on a first visit (the disclaimer is enough to read), and never
        // for somebody whose details are already filled in.
        if (canUseGoalPersonalization(access) && visits >= 2) {
          try {
            if (!localStorage.getItem(FIT_ME_HINT_KEY)) {
              const p = await readPersonalizationProfile();
              const done = p.sex && p.ageYears && p.weightKg && p.heightCm && p.activityLevel;
              if (!done) setShowFitMeHint(true);
            }
          } catch {
            /* ignore */
          }
        }
      }
    })();
  }, [router]);

  if (access === null) return null; // loading / redirecting

  const payYearly =
    payYearlyChoice ?? (access.status === "expired" && access.previousYearly);

  // Prefill the buyer's account email on Paystack so the webhook can match the
  // payment to this account.
  const withEmail = (url: string) =>
    email ? `${url}?email=${encodeURIComponent(email)}` : url;

  // A dietitian's patient whose time with her ran out (or who she paused):
  // ONLY her price and a Pay button, never Glufloat's own plans (founder,
  // 2026-10-17). Paying her brings them straight back (lib/patientPaysServer.ts).
  if (access.status === "expired" && access.practice) {
    const pr = access.practice;
    return (
      <>
        <Navbar />
        <main className="flex flex-1 items-center justify-center bg-mist px-4 pb-24 pt-28">
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-[0_16px_40px_-18px_rgba(12,45,77,0.35)]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
              <Stethoscope className="h-6 w-6" strokeWidth={2.2} />
            </span>
            {pr.first ? (
              <>
                <h1 className="mt-4 font-display text-2xl font-bold text-ink">Welcome. You are with {pr.name}.</h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  Pay {naira(pr.price)} for your first month to start using Glufloat with {pr.name}.
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-4 font-display text-2xl font-bold text-ink">Your time with {pr.name} has ended.</h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  Pay {naira(pr.price)} for one more month to keep using Glufloat with {pr.name}. Your meals and sugar tests are
                  kept safe.
                </p>
              </>
            )}
            <PayDietitian price={pr.price} className="mt-6" />
            <p className="mt-3 text-xs text-ink-soft">Pay by card, bank transfer or USSD.</p>
          </div>
        </main>
      </>
    );
  }

  // Trial ended and no active subscription. This is the SINGLE paywall — the
  // landing page never links straight to Paystack, it always lands here.
  // The plan list, shared by the expired screen and the "Pay now" sheet a
  // person on the free week can open (founder, 2026-11-20). `currentTier` is
  // the plan to highlight (null = none), `tag` its label.
  const planPicker = (currentTier: Tier | null, tag: string) => {
    // The plan names and blurbs are the founder's words (2026-11-20). TIER_LABEL
    // stays "Glufloat" for Basic elsewhere (the membership badge, qa.mjs).
    const PLAN_NAME = { basic: "Glufloat Basic", plus: "Glufloat Plus", dietitian: "Glufloat Premium" } as const;
    const naira0 = (kobo: number) => nairaLabel(kobo).replace(/^N/, "₦");
    // A Glufloat doctor's patient is offered Premium only (not one a creator
    // brought): it is the plan that keeps their doctor in the chat.
    const TIER_COPY: { tier: "basic" | "plus" | "dietitian"; blurb: string }[] = premiumOnly && doctor
      ? [{ tier: "dietitian", blurb: doctor.nurse ? "Everything in Plus, with a dietitian you can chat with." : `Everything in Glufloat, and chat with ${doctor.name}` }]
      : [
          { tier: "basic", blurb: "Access Glufloat and get general meal guidance, without calorie-based personalisation." },
          { tier: "plus", blurb: "Meals personalised to your daily calorie needs, goals, and health profile." },
          { tier: "dietitian", blurb: "Everything in Plus, with a dietitian you can chat with." },
        ];
    // Yearly only when the yearly pages exist (lib/access.ts).
    const showYearly = YEARLY_ENABLED && payYearly;
    return (
          <>
            {YEARLY_ENABLED && (
              <div className="mt-4">
                <BillingToggle yearly={payYearly} onChange={setPayYearly} />
              </div>
            )}
            {/* A creator's code: the monthly plans at 20% off, through our own
                Paystack payment (lib/creatorsServer.ts). Everyone without a
                code sees exactly what they saw before. */}
            {creator?.prices && !showYearly && creator.code && (
              <p className="mt-5 rounded-2xl bg-leaf/10 px-3 py-2.5 text-sm font-semibold text-leaf-deep">
                Code {creator.code}: 20% off. {creator.discountLeft === 1 ? "This is your last month at this price." : `You have ${creator.discountLeft} months left at this price.`}
              </p>
            )}
            {creator?.gift && (
              <p className="mt-5 rounded-2xl bg-white/90 px-3 py-2.5 text-sm font-semibold text-leaf-deep">
                {giftOwner(creator.gift.from)} gift: 20% off your first month.{showYearly ? " It is on the monthly plans." : ""}
              </p>
            )}
            {creator?.prices && showYearly && creator.code && (
              <p className="mt-5 text-sm text-ink-soft">Your 20% off with code {creator.code} is on the monthly plans.</p>
            )}
            {codePayErr && <p className="mt-3 text-sm font-semibold text-verdict-red">{codePayErr}</p>}
            <div className="mt-4 space-y-2.5">
              {creator?.prices && !showYearly
                ? TIER_COPY.map((t) => (
                    <button
                      key={t.tier}
                      type="button"
                      onClick={async () => {
                        setCodePayErr("");
                        const e = await payWithCode(t.tier);
                        if (e) setCodePayErr(e);
                      }}
                      className={`block w-full rounded-2xl border-2 bg-white p-3.5 text-left transition-colors ${
                        t.tier === currentTier ? "border-brand" : "border-line hover:border-brand/40"
                      }`}
                    >
                      {t.tier === currentTier && tag && (
                    <span className="mb-1.5 inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white">{tag}</span>
                  )}
                  <span className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-ink">
                          {PLAN_NAME[t.tier]}: {naira0(creator.prices![t.tier])}/month{" "}
                          <span className="font-sans text-xs font-semibold text-ink-soft line-through">{naira0(TIER_AMOUNTS[t.tier])}</span>
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-ink-soft">{t.blurb}</span>
                    </button>
                  ))
                : TIER_COPY.map((t) => (
                <a
                  key={t.tier}
                  href={withEmail((showYearly ? PAYSTACK_YEARLY_URLS : PAYSTACK_URLS)[t.tier])}
                  className={`block rounded-2xl border-2 bg-white p-3.5 text-left transition-colors ${
                    t.tier === currentTier
                      ? "border-brand"
                      : "border-line hover:border-brand/40"
                  }`}
                >
                  {t.tier === currentTier && tag && (
                    <span className="mb-1.5 inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white">{tag}</span>
                  )}
                  <span className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-ink">
                      {PLAN_NAME[t.tier]}:{" "}
                      {showYearly
                        ? `${naira0(TIER_YEARLY_AMOUNTS[t.tier])}/year`
                        : `${naira0(TIER_AMOUNTS[t.tier])}/month`}
                    </span>
                  </span>
                  <span className="mt-1 block text-sm text-ink-soft">{t.blurb}</span>
                  {showYearly && (
                    <span className="mt-1 block text-sm font-semibold text-leaf-deep">
                      That is {naira0(TIER_YEARLY_AMOUNTS[t.tier] / 12)} a month. You save{" "}
                      {naira0(TIER_AMOUNTS[t.tier] * 12 - TIER_YEARLY_AMOUNTS[t.tier])}.
                    </span>
                  )}
                </a>
              ))}
            </div>
            {/* Somebody who heard a creator's code and has never paid can still add it here. */}
            {creator?.canAdd && (
              <div className="mt-5">
                <CodeBox onAdd={addCode} />
              </div>
            )}
          </>
    );
  };

  if (access.status === "expired") {
    // A renewal is highlighted at the SAME tier they last paid for, never a
    // silent downgrade to Basic pricing. Someone who never paid starts at
    // Basic, same as before.
    // Someone who never paid has no plan: point at Plus, the plan their free
    // trial gave them (founder, 2026-11-20). A doctor's patient sees Premium
    // only and needs no tag.
    const currentTier = access.lapsed ? (premiumOnly ? "dietitian" : access.previousTier ?? "basic") : premiumOnly ? null : "plus";
    return (
      <>
        <Navbar />
        <main className="relative flex flex-1 items-start justify-center bg-[#f1f3fb] px-4 pb-16 pt-[57vw] lg:min-h-svh lg:justify-start lg:pl-[9%] lg:pt-28">
          <PhotoBackdrop />
          <div className="relative w-full max-w-md rounded-[28px] bg-white/25 lg:bg-white ring-1 ring-white/70 px-4 py-5 text-center shadow-[0_40px_90px_-40px_rgba(0,0,0,0.6)] sm:p-7">
            {/* Somebody who paid us last month must never be told their free trial
                is over. `lapsed` is how getAccess tells the two apart. */}
            <h1 className="mx-auto w-fit rounded-full bg-white/90 px-4 py-0.5 font-display text-2xl font-bold text-ink lg:bg-transparent">
              {access.lapsed
                ? access.previousYearly
                  ? "Your year is over."
                  : "Your month is over."
                : "Your free trial is over."}
            </h1>
            <p className="mx-auto mt-2 w-fit rounded-2xl bg-white/90 px-3 py-1.5 text-sm font-medium leading-snug text-ink">
              {premiumOnly && doctor
                ? `To get meals in line with your daily calorie target and chat with ${doctor.nurse ? "our dietitian" : doctor.name}, subscribe to Glufloat Premium. Cancel any time.`
                : "Choose a plan to keep Glufloat. Cancel any time."}
            </p>
            {planPicker(currentTier, access.lapsed ? "Renew" : "What you had in your free trial")}
          </div>
        </main>
      </>
    );
  }

  // anon/new are redirected in the effect; only trial/subscribed render here.
  if (access.status !== "trial" && access.status !== "subscribed") return null;

  // "Chat with dietitian" only ever shows for someone actually entitled to it
  // — never during trial (canUseDietitianChat is false for every trial Access
  // value by construction), same gate the old inline card used.
  const hospital = access.status === "subscribed" ? access.hospital : undefined;
  const dashboardTabs = ALL_DASHBOARD_TABS.filter(
    (t) => t.id !== "dietitian" || canUseDietitianChat(access),
  ).map((t) =>
    // A hospital patient chats with their hospital's own dietitian or doctor;
    // a dietitian's patient chats with her.
    t.id === "dietitian"
      ? {
          ...t,
          label: hospital
            ? hospital.kind === "dietitian"
              ? "Chat with your dietitian"
              : "Chat with your care team"
            : doctor && !doctor.nurse
              ? "Chat with your doctor"
              : t.label,
          dot: chatUnread && activeTab !== "dietitian",
        }
      : t,
  );
  // A phone's bottom bar: the daily sections, then "More" (lit while one of
  // its sections is open).
  const inMore = rewards.on ? IN_MORE_REWARDS : IN_MORE;
  const bottomTabs: DashboardTabDef[] = [
    ...dashboardTabs.filter((t) => !inMore.has(t.id as DashboardTabId)),
    {
      id: "more",
      label: "More",
      shortLabel: "More",
      icon: <Menu className="h-4.5 w-4.5" strokeWidth={2.2} />,
      // A chat reply waiting: Chat now lives in More.
      dot: dashboardTabs.some((t) => t.id === "dietitian" && t.dot),
    },
  ];
  const bottomActive = inMore.has(activeTab) || moreOpen ? "more" : activeTab;
  const moreItems = dashboardTabs
    .filter((t) => inMore.has(t.id as DashboardTabId))
    .map((t) => ({
      id: t.id,
      label: t.label,
      icon: t.icon,
      dot: t.dot,
      sub: t.id === "invite" ? "Earn a reward when a friend subscribes" : undefined,
    }));
  const signOut = async () => {
    setMoreOpen(false);
    await signOutOfAccount();
    clearAccessCache();
    router.replace("/");
  };
  // Notes on top of the blue card: a practice's one note (hers), or each
  // hospital doctor's and dietitian's own note.
  const careNotes =
    hospital?.kind === "dietitian"
      ? hospital.rules?.note
        ? [{ name: hospital.name, role: "dietitian" as const, note: hospital.rules.note }]
        : []
      : hospital
        ? hospital.notes
        : (doctor?.notes ?? []);

  // The badge names the actual plan a subscriber is on, not just "Membership"
  // — someone paying for Plus or Premium should see that reflected, not a
  // generic label that reads the same for every tier.
  const badge =
    access.status === "trial"
      ? { label: `Free trial: ${access.daysLeft} ${access.daysLeft === 1 ? "day" : "days"} left`, tone: "bg-verdict-green/15 text-leaf-deep" }
      : {
          label:
            access.daysLeft > 366 || access.hospital
              ? `${TIER_LABEL[access.tier]}: active`
              : `${TIER_LABEL[access.tier]}: ${access.daysLeft} ${access.daysLeft === 1 ? "day" : "days"} left`,
          tone: "bg-brand/10 text-brand-deep",
        };
  // A hospital patient never pays Glufloat, so they are never asked to renew.
  const renewSoon = access.status === "subscribed" && !access.hospital && access.daysLeft <= 5;
  // A trial used to run out with no warning at all: a green day count, then a locked
  // door the next morning. daysLeft is TRIAL_DAYS on the start day, so 1 is the last
  // day whatever the length.
  const trialEnding = access.status === "trial" && access.daysLeft <= 1;
  // A yearly member renews for a year, at the yearly price, on the yearly page.
  const renewYearly = access.status === "subscribed" && access.yearly && YEARLY_ENABLED;
  // A Glufloat doctor's patient renews on Premium only (founder, 2026-11-16),
  // even if they were on Basic or Plus before they joined their doctor.
  const renewTier = access.status === "subscribed" ? (premiumOnly && !hospital ? "dietitian" : access.tier) : "basic";
  const renewPriceLabel =
    access.status === "subscribed"
      ? nairaLabel((renewYearly ? TIER_YEARLY_AMOUNTS : TIER_AMOUNTS)[renewTier])
      : "";
  const renewUrl =
    access.status === "subscribed"
      ? withEmail((renewYearly ? PAYSTACK_YEARLY_URLS : PAYSTACK_URLS)[renewTier])
      : "";
  // A doctor's patient who is not on Premium yet (free week, or Basic/Plus).
  const doctorNeedsPremium =
    premiumOnly && !hospital && (access.status === "trial" || (access.status === "subscribed" && access.tier !== "dietitian"));

  return (
    <>
      <Navbar />
      <FeedbackPopup paying={access.status === "subscribed" && !access.hospital} />
      <ToastHost />
      <MeasureGuide />

      {renewSoon && (
        <div className="fixed inset-x-0 top-16 z-40 bg-verdict-yellow/95 px-4 py-2.5 text-center text-sm font-semibold text-ink shadow-md">
          Your {access.status === "subscribed" && access.yearly ? "year" : "month"} ends in {access.daysLeft} {access.daysLeft === 1 ? "day" : "days"}.{" "}
          {creator?.prices && access.status === "subscribed" && !renewYearly ? (
            // Still inside the first 3 months on a creator's code: renew at 20% off.
            <button
              type="button"
              onClick={() => payWithCode(renewTier)}
              className="font-semibold underline hover:text-brand-deep"
            >
              Renew for {nairaLabel(creator.prices[renewTier])} (20% off{creator.code ? " with your code" : ""}) to keep Glufloat.
            </button>
          ) : (
            <a href={renewUrl} className="underline hover:text-brand-deep">
              Renew for {renewPriceLabel} to keep Glufloat.
            </a>
          )}
        </div>
      )}

      {/* The two banners cannot both show: one is trial, the other subscribed.
          Trial previewed goal-based personalization across all 3 plans, so the
          banner sends them to compare plans rather than assuming one tier. */}
      {trialEnding && (
        <div className="fixed inset-x-0 top-16 z-40 bg-verdict-yellow/95 px-4 py-2.5 text-center text-sm font-semibold text-ink shadow-md">
          Your free trial ends tomorrow.{" "}
          {/* It used to link to /#pricing, whose buttons say "Open my app" to
              somebody on the trial and send them straight back here. */}
          <button type="button" onClick={() => setShowPayNow(true)} className="underline hover:text-brand-deep">
            Choose a plan to keep Glufloat.
          </button>
        </div>
      )}

      {/* "Pay now" during the free week (founder, 2026-11-20). The paid time
          starts when the free days end (lib/paymentGrant.ts), so paying early
          loses nothing. A portal, like every full-screen sheet here. */}
      {showPayNow &&
        access.status === "trial" &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] overflow-y-auto bg-[#f1f3fb]"
          >
          <div className="relative flex min-h-full items-start justify-center px-4 pb-10 pt-[57vw] lg:justify-start lg:pl-[9%] lg:pt-20">
            <PhotoBackdrop />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pay-now-title"
              className="relative w-full max-w-md rounded-[28px] bg-white/25 lg:bg-white ring-1 ring-white/70 px-4 py-5 text-center shadow-[0_40px_90px_-40px_rgba(0,0,0,0.6)] sm:p-7"
            >
              <button
                type="button"
                onClick={() => setShowPayNow(false)}
                aria-label="Close"
                className="absolute right-3 top-3 text-ink-soft transition-colors hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
              <h2 id="pay-now-title" className="mx-auto w-fit rounded-full bg-white/90 px-4 py-0.5 font-display text-2xl font-bold text-ink">
                Pay now
              </h2>
              <p className="mx-auto mt-2 w-fit rounded-2xl bg-white/90 px-3 py-1.5 text-sm font-medium leading-snug text-ink">
                You keep your {access.daysLeft} free {access.daysLeft === 1 ? "day" : "days"}. Your paid time starts
                after {access.daysLeft === 1 ? "it ends" : "they end"}.
              </p>
              {planPicker(premiumOnly ? null : "plus", "Recommended")}
            </div>
          </div>
          </div>,
          document.body,
        )}

      {/* A centered modal-style notice, not a corner toast (founder
          instruction, 2026-08-30: "should appear at the middle of the
          screen"), solid brand blue with white text (house rule: a surface
          is either blue or green, never a neutral dark card). Shown once per
          device. Dismissed by its own close button, tapping "My details" in the
          bottom nav, or tapping the backdrop. */}
      {showFitMeHint && !rewards.on && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4"
          onClick={dismissFitMeHint}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xs rounded-2xl bg-brand p-5 text-center shadow-[0_24px_60px_-20px_rgba(12,42,71,0.6)]"
          >
            <button
              type="button"
              onClick={dismissFitMeHint}
              aria-label="Dismiss"
              className="absolute right-3 top-3 text-white/70 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="text-base font-semibold leading-snug text-white">
              Tap &quot;My details&quot; to set up your daily calorie target.
            </p>
          </div>
        </div>
      )}

      {/* No overflow-hidden here: it clipped the decorative glow below (harmless
          to drop, since the glow sits above main's own top edge anyway) — and
          it would also break `position: sticky` on DashboardLeftNav below. */}
      <main className="relative flex-1 bg-gradient-to-b from-mint/50 via-mist to-mist pb-32 pt-28 md:pb-16">
        <div
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 max-w-2xl bg-gradient-to-br from-brand/15 via-leaf/10 to-transparent blur-3xl"
          aria-hidden
        />
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6 md:max-w-5xl">
          {/* Desktop-only left nav (founder instruction) beside the content
              column; the mobile bottom bar (DashboardBottomNav, below) is
              untouched and hidden here via md:hidden instead. */}
          <div className="md:flex md:items-start md:gap-6">
            <div className="hidden md:block">
              <DashboardLeftNav tabs={dashboardTabs} active={activeTab} onSelect={selectTab} />
            </div>
            <div className="min-w-0 md:flex-1">
          {/* The milestones they have reached ("levels" until 2026-12-27), top left,
              from "Milestone 0"; their plan
              is always top right (founder, 2026-12-26). The 0 is red, on
              his word. The greeting and "Eat the food you love, the
              right way" above the meals were taken out (founder, 2026-12-23). */}
          <h1 className="sr-only">Your Glufloat dashboard</h1>
          {/* Room for the yellow bar, two lines on a phone, which is fixed over this. */}
          {(trialEnding || renewSoon) && <div className="h-7" aria-hidden />}
          {/* The prize, just under the menu, well clear of the milestone line (founder, 2026-12-28). Only for
              somebody who can win it, and not again once this round is won. */}
          {rewards.on && activeTab === "todaysmeal" && !progress && rewards.data?.prizes && !rewards.data.blocked && !rewards.data.round?.reachedAt && (
            <button
              type="button"
              onClick={() => setProgress(true)}
              className={`${trialEnding || renewSoon ? "" : "-mt-10"} mb-7 flex w-full items-center gap-2.5 rounded-full bg-leaf-deep py-2.5 pl-4 pr-3 text-left text-white transition-colors hover:bg-leaf`}
            >
              <Trophy className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
              <span className="flex-1 font-display text-base font-bold leading-tight">Win ₦{REWARD_NAIRA.toLocaleString("en-US")} this month</span>
              <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />
            </button>
          )}
          <div className="flex items-center gap-2">
            {rewards.on && rewards.data && !rewards.data.blocked && (
              <button
                type="button"
                aria-label={rewards.data.level ? `You reached Milestone ${rewards.data.level}. Open your progress` : "Milestone 0. Open your progress"}
                onClick={() => {
                  setActiveTab("todaysmeal");
                  setProgress(true);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-3 text-xs font-bold transition-colors ${
                  rewards.data.level ? "bg-leaf-deep text-white hover:bg-leaf" : "bg-white text-ink-soft ring-1 ring-inset ring-line hover:text-ink"
                }`}
              >
                <Star className={`h-4 w-4 ${rewards.data.level ? "fill-current" : ""}`} aria-hidden />
                <span>Milestone {rewards.data.level || <span className="text-verdict-red">0</span>}</span>
              </button>
            )}
            <div className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badge.tone}`}>
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {badge.label}
            </div>
          </div>
          {/* Somebody who wants to pay before the free week is over could not
              find a way (founder, 2026-11-20). A doctor's patient already has
              their own Premium line below. */}
          {/* Not on the last day: the yellow bar and the board ask then (founder, 2026-12-29). */}
          {access.status === "trial" && !doctorNeedsPremium && !trialEnding && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
              Want to pay now? Your free days stay.
              <button
                type="button"
                onClick={() => setShowPayNow(true)}
                className="rounded-full bg-leaf px-3 py-1 text-sm font-bold text-white transition-colors hover:bg-leaf-deep"
              >
                Pay now
              </button>
            </p>
          )}
          {/* Said plainly, once (founder agreed, 2026-10-12): the hospital pays,
              and the hospital's doctors and dietitians can see the record. */}
          {/* A Glufloat doctor's patient: who looks after them, and what the doctor sees. */}
          {!hospital && doctor && (
            <p className="mt-2 flex items-start gap-2 rounded-2xl bg-brand/[0.06] px-3.5 py-2.5 text-sm text-ink ring-1 ring-inset ring-brand/10">
              <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2.2} />
              <span>
                {doctor.nurse ? (
                  <>
                    <span className="font-semibold">{doctor.name}</span> helps you with your diabetes on Glufloat. Your nurse can see your
                    name, the meals you save, and your sugar tests before and after meals. Nothing else.
                  </>
                ) : (
                  <>
                    <span className="font-semibold">{doctor.name}</span> looks after your diabetes on Glufloat. Your doctor can see
                    your meals and sugar tests.
                  </>
                )}
                {doctorNeedsPremium && (
                  <>
                    {" "}
                    To get meals in line with your daily calorie target and chat with {doctor.nurse ? "our dietitian" : "your doctor"}, subscribe to Glufloat Premium.{" "}
                    {creator?.gift && creator.prices ? (
                      // A friend's gift: the first month at 20% off, on our own checkout.
                      <button
                        type="button"
                        onClick={async () => setCodePayErr((await payWithCode("dietitian")) ?? "")}
                        className="font-semibold text-brand underline hover:text-brand-deep"
                      >
                        Subscribe to Premium ({nairaLabel(creator.prices.dietitian)} for your first month, 20% off from{" "}
                        {creator.gift.from ?? "your friend"})
                      </button>
                    ) : (
                      <a href={withEmail(PAYSTACK_URLS.dietitian)} className="font-semibold text-brand underline hover:text-brand-deep">
                        Subscribe to Premium ({nairaLabel(TIER_AMOUNTS.dietitian)} a month)
                      </a>
                    )}
                    {codePayErr && <span className="mt-1 block font-semibold text-verdict-red">{codePayErr}</span>}
                  </>
                )}
              </span>
            </p>
          )}
          {hospital && (
            <p className="mt-2 flex items-start gap-2 rounded-2xl bg-brand/[0.06] px-3.5 py-2.5 text-sm text-ink ring-1 ring-inset ring-brand/10">
              <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2.2} />
              <span>
                {hospital.kind === "dietitian" ? (
                  <>
                    Your diabetes care on Glufloat comes from <span className="font-semibold">{hospital.name}</span>. Your
                    dietitian can see your meals and sugar tests.
                  </>
                ) : (
                  <>
                    <span className="font-semibold">{hospital.name}</span> pays for your Glufloat. Your hospital can see your
                    meals and sugar tests.
                  </>
                )}
                {/* Their own payment to the dietitian or hospital, counting down (patient-paid-schema.sql). */}
                {programmeLine(hospital) && <span className="mt-1 block font-semibold">{programmeLine(hospital)}</span>}
              </span>
            </p>
          )}
          {/* A dietitian's patient pays her in the app: from 5 days before
              their time ends, the next month is one tap away. */}
          {hospital?.kind === "dietitian" && hospital.price !== null && hospital.paidUntil &&
            new Date(hospital.paidUntil).getTime() - Date.now() <= 5 * 86400000 && (
              <div className="mt-2 rounded-2xl bg-verdict-yellow/15 px-3.5 py-3 ring-1 ring-inset ring-verdict-yellow/40">
                <p className="text-sm text-ink">
                  Pay {hospital.name} for next month now, so nothing stops. Your new month starts when this one ends.
                </p>
                <PayDietitian price={hospital.price} label={`Pay ${naira(hospital.price)} for next month`} className="mt-2.5 sm:max-w-xs" />
              </div>
            )}

          {/* ONE panel container, ONE tab visible at a time — no more
              always-visible zone (founder instruction, 2026-08-30: clicking
              any nav icon must hide every OTHER panel's content, including
              the calorie/month snapshot and today's meal, not just swap the
              search/build/report/dietitian panels below them). Nothing here
              is ever unmounted when its tab is inactive — only hidden with
              CSS — so no component loses state or behaviour by being
              tabbed; `MonthReport` (Doctor's report) can still ask
              `LogReading` to open via the `ADD_READING_FOR` window event,
              which now also switches back to "todaysmeal" so the opened form
              actually lands on screen (see the effect above). */}
          <div id="dashboard-panel" className="mt-4 scroll-mt-24 space-y-4">
            {rewards.on && activeTab === "todaysmeal" && (
              <div role="group" aria-label="Today" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 ring-1 ring-line">
                {[false, true].map((p) => (
                  <button
                    key={String(p)}
                    type="button"
                    aria-pressed={progress === p}
                    onClick={() => setProgress(p)}
                    className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-3 text-[15px] font-bold transition-colors ${
                      progress === p ? "bg-brand text-white" : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {p ? "My progress" : "Today\u2019s meals"}
                    {p && !progress && <ChevronRight className="h-4.5 w-4.5 shrink-0" strokeWidth={3} aria-hidden />}
                  </button>
                ))}
              </div>
            )}
            {rewards.on && activeTab === "todaysmeal" && progress && <MyProgress onInvite={() => selectTab("invite")} />}
            <div className={activeTab === "todaysmeal" && !(rewards.on && progress) ? "space-y-4" : "hidden"}>
              {/* This week's goal sits here once the sugar targets are saved or skipped. */}
              {!rewards.on && <WeeklyGoal place="top" />}

              {/* A meal test waiting for its 2-hour check comes first: it has a
                  clock on it, and nothing else on this screen does. Renders
                  nothing when there is no meal test today. */}
              <MealTestDue
                onOpenReport={() => {
                  setActiveTab("report");
                  scrollToPanel();
                }}
              />

              {/* Today's meal first, alone above the fold (UX review,
                  2026-10-07): the answer a person opened the app for. The
                  calorie tile, the first-steps card and the extras now sit
                  under it instead of in front of it. */}
              {/* Asked once here only of somebody who filled in My details before
                  the question existed (2026-12-23). */}
              <SugarTargetsAsk personalize={canUseGoalPersonalization(access)} onDone={goalToTop} />
              {/* A hospital patient whose hospital links its own records
                  system: asked once (emr-schema.sql, #46). */}
              <EmrSharePrompt mode="ask" />
              {/* Notes from their dietitian or hospital care team, right above the meal. */}
              <DietitianNote
                notes={careNotes}
                onReply={canUseDietitianChat(access) ? () => selectTab("dietitian") : undefined}
              />
              <div id="todays-meal" className="scroll-mt-24">
                <TodaysMeal
                  onOpenDetails={() => selectTab("personalize")}
                  openMeal={openMeal}
                  personalize={canUseGoalPersonalization(access)}
                />
              </div>

              {/* Basic: "upgrade to Plus" for calorie-sized meals; Plus: the
                  dietitian on Premium. Once a week at most. Not for a doctor's
                  patient (their own Premium line), a hospital or practice patient. */}
              {access.status === "subscribed" && !hospital && !premiumOnly && (
                <UpgradeNudge tier={access.tier} creator={creator} withEmail={withEmail} urls={PAYSTACK_URLS} />
              )}

              {/* Meal reminders, the weigh-in, the medicine-name and nut-allergy
                  questions and the invite card moved off Today (founder,
                  2026-12-02: Today showed too much). Reminders and invites are
                  in "More"; the three questions are on My details. */}

              {/* The green sugar card: their targets always in view (2026-12-23). */}
              {/* Once a day, after a meal is opened (founder, 2026-12-28): she stands
                  behind the green sugar card, so nothing may sit between them. */}
              {!(hospital && access.daysLeft <= 1) && (
                <Placard
                  endsToday={trialEnding || (renewSoon && access.daysLeft <= 1)}
                  onChoosePlan={() => (access.status === "trial" ? setShowPayNow(true) : selectTab("plan"))}
                />
              )}
              <SugarCard
                onSetTargets={() => selectTab("targets")}
                onOpenReport={() => {
                  setActiveTab("report");
                  scrollToPanel();
                }}
              />

              {!rewards.on && <WeeklyGoal place="below" />}

              <MoreAboutYou
                personalize={canUseGoalPersonalization(access)}
                onAnswer={() => {
                  setMoreQuestions((n) => n + 1);
                  selectTab("personalize");
                }}
              />

              <DashboardSnapshot show={canUseGoalPersonalization(access)} />

              {/* "Two quick things to start with" (FirstStepsChecklist) was taken off
                  Today on 2026-12-17 (founder): the meal card now asks for My details
                  itself, and its other step, "Eat today's meal", repeated the card. */}

              <VarietyNudge onOpenFood={openInSearch} />

              {/* A creator's code, during the free week only. */}
              <CreatorCodeToday creator={creator} trial={access.status === "trial"} />
            </div>

            {/* Saving sends the person down to today's meal (`onSaved`) so a
                save is never left ambiguous — the toast confirms it, landing
                on the meal card confirms it a second, unmissable way. */}
            <div className={activeTab === "planned" ? "" : "hidden"}>
              <PlannedMeals
                personalize={canUseGoalPersonalization(access)}
                active={activeTab === "planned"}
                onGoToday={() => selectTab("todaysmeal")}
              />
            </div>

            <div className={activeTab === "personalize" ? "space-y-4" : "hidden"}>
              {/* Moved here from Today (2026-12-02): each shows only when it
                  has something to ask. */}
              <WeighInReminder />
              <NutAllergyPrompt onOpenDetails={() => selectTab("personalize")} />
              <MedicineNamePrompt onOpenDetails={() => selectTab("personalize")} />
              <EmrSharePrompt mode="setting" />
              <PersonalizationSettings
                active={activeTab === "personalize"}
                openMore={moreQuestions}
                showGoals={canUseGoalPersonalization(access)}
                onSaved={scrollToMeal}
                dietitian={{
                  canChat: canUseDietitianChat(access),
                  onOpenChat: () => selectTab("dietitian"),
                  premiumUrl: withEmail(PAYSTACK_URLS.dietitian),
                }}
              />
            </div>

            <div className={activeTab === "search" ? "" : "hidden"}>
              <CollapsibleCard
                open={activeTab === "search"}
                onToggle={() => selectTab("search")}
                tone="blue"
                icon={<Search className="h-6 w-6" strokeWidth={2.2} />}
                header={
                  <span className="font-display text-lg font-bold leading-snug text-ink">
                    Check a food
                  </span>
                }
              >
                <div className="mt-2">
                  <SearchPanel
                    initialFood={seedSearch}
                    onBuildMeal={(food) => buildMeal([food])}
                    onOpenPlate={buildMeal}
                    personalize={canUseGoalPersonalization(access)}
                  />
                </div>
                {/* Ties the ritual to the next meal-time reminder. */}
                <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-mist px-4 py-3 text-sm font-semibold text-ink">
                  <Clock className="h-4 w-4 shrink-0 text-brand" />
                  {checkBackMessage()}
                </div>
              </CollapsibleCard>
            </div>

            <div className={activeTab === "meal" ? "" : "hidden"}>
              <CollapsibleCard
                open={activeTab === "meal"}
                onToggle={() => selectTab("meal")}
                tone="green"
                icon={<ListChecks className="h-6 w-6" strokeWidth={2.2} />}
                header={
                  <span className="font-display text-lg font-bold leading-snug text-ink">
                    Check your meal
                  </span>
                }
              >
                <div className="mt-2">
                  <MealBuilder initialFoods={seedMeal} />
                </div>
                <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-mist px-4 py-3 text-sm font-semibold text-ink">
                  <Clock className="h-4 w-4 shrink-0 text-brand" />
                  {checkBackMessage()}
                </div>
              </CollapsibleCard>
            </div>

            <div className={activeTab === "report" ? "" : "hidden"}>
              <MonthReport open={activeTab === "report"} onToggle={() => selectTab("report")} />
            </div>

            {activeTab === "targets" && <SugarTargetsForm onDone={goalToTop} />}

            {/* Its own tab with its own icon — never folded into "Doctor's
                report", even though both are medical-adjacent. Dietitian
                tier only; the tab itself is already filtered out of
                `dashboardTabs` for anyone not entitled, so this can never be
                the active tab for them, but the access check stays here too
                (same belt-and-suspenders pattern as the rest of the app). */}
            {/* "More" sections (2026-12-02). */}
            <div className={activeTab === "invite" ? "" : "hidden"}>
              <InviteFriends active={activeTab === "invite"} />
            </div>
            <div className={activeTab === "reminders" ? "" : "hidden"}>
              {activeTab === "reminders" && <MealReminders />}
            </div>
            <div className={activeTab === "password" ? "" : "hidden"}>
              {activeTab === "password" && <ChangePassword />}
            </div>
            {/* Rendered only while open: its badge would otherwise repeat the
                one under the greeting, and two copies confuse a screen reader. */}
            {activeTab === "plan" && (
            <div>
              <section aria-label="My plan" className="relative overflow-hidden rounded-[28px] bg-[#f1f3fb] px-3 pb-3 pt-[57%] text-center sm:px-6 sm:pb-6">
                <PhotoBackdrop band />
                <div className="relative mx-auto max-w-md rounded-[22px] bg-white/25 ring-1 ring-white/70 px-4 py-5">
                <h2 className="mx-auto w-fit rounded-full bg-white/90 px-4 py-0.5 font-display text-lg font-bold text-ink">My plan</h2>
                <p className={`mx-auto mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${badge.tone}`}>{badge.label}</p>
                {hospital ? (
                  <p className="mt-4 text-sm text-ink-soft">Your diabetes care on Glufloat comes from {hospital.name}.</p>
                ) : (
                  <>
                    <p className="mx-auto mt-2 w-fit rounded-2xl bg-white/90 px-3 py-1.5 text-sm font-medium leading-snug text-ink">
                      {access.status === "trial"
                        ? "Want to pay now? Your free days stay."
                        : "To renew or change your plan, pick one below. The days you have left are kept."}
                    </p>
                    {planPicker(
                      access.status === "subscribed" ? (premiumOnly ? "dietitian" : access.tier) : premiumOnly ? null : "plus",
                      access.status === "subscribed" ? "Your plan" : "Recommended",
                    )}
                  </>
                )}
                </div>
              </section>
            </div>
            )}

            {canUseDietitianChat(access) && (
              <div className={activeTab === "dietitian" ? "" : "hidden"}>
                {/* The in-app chat (2026-10-15). */}
                <PatientChat active={activeTab === "dietitian"} />
              </div>
            )}
          </div>
            </div>
          </div>
        </div>
      </main>

      <div className="md:hidden">
        <DashboardBottomNav tabs={bottomTabs} active={bottomActive} onSelect={selectTab} />
      </div>
      {rewards.on && (
        <Celebration
          onProgress={() => {
            setActiveTab("todaysmeal");
            setProgress(true);
            scrollToPanel();
          }}
        />
      )}
      <MoreSheet
        open={moreOpen}
        items={moreItems}
        activeId={activeTab}
        onSelect={selectTab}
        onSignOut={() => void signOut()}
        onClose={() => setMoreOpen(false)}
      />
    </>
  );
}
