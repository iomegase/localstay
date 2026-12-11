"use client";

import {
  BedDouble,
  BookOpen,
  Heart,
  LogIn,
  UsersRound,
  Wifi,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { GuideLodgingVideoButton } from "@/features/guide-app/components/GuideLodgingVideoButton";
import type {
  GuideLodging,
  GuidePoi,
  GuideView,
} from "@/features/guide-app/types";
import { haversineMeters } from "@/features/transport/lib/geo";
import {
  GuideFavoriteBentoCard,
  type BentoPoi,
} from "../GuideFavoriteBentoCard";
import {
  formatDistanceMeters,
  primaryTravel,
  STAY_HOME_EXCLUDED_CATEGORIES,
  type TravelTimeValues,
} from "./poi-search";
import { formatFrenchPlaceReference } from "@/shared/lib/french-place";
import { formatGuideHour } from "./stay-styles";
import { useGuideI18n } from "@/features/guide-i18n/components/GuideI18nContext";

/** « Le 305 » → { lead: « Bienvenue au », name: « 305 » } (spec 054 AC-01-02). */
export function splitWelcome(name: string): { lead: string; name: string } {
  const reference = formatFrenchPlaceReference(name);
  // « aux » avant « au » et article suivi d'un espace : « aux Hauts… » ne doit pas donner « au » + « x Hauts… ».
  const match = reference.match(/^(aux(?=\s)|au(?=\s)|à la(?=\s)|à l['’"]|à(?=\s))\s*(.*)$/);
  if (!match) return { lead: "Bienvenue", name };
  const elided = /['’"]$/.test(match[1]);
  return {
    lead: `Bienvenue ${elided ? match[1].slice(0, -2) : match[1]}`.trim(),
    name: elided ? `${match[1].slice(-2)}${match[2]}` : match[2],
  };
}

/** Champs d'un lieu utiles au carrousel (lieux privés ou de démonstration). */
export type StayPoiCard = BentoPoi &
  Pick<GuidePoi, "latitude" | "longitude"> & { travel?: TravelTimeValues };

export function GuideStayHome<P extends StayPoiCard>({
  lodging,
  pois,
  onNavigate,
  onOpenWifi,
  onOpenPoi,
  onShowPoiOnMap,
  travelTimes,
  transportEntry,
}: {
  lodging: GuideLodging;
  pois: P[];
  departureDone: number;
  onNavigate: (
    view: Extract<GuideView, "arrival" | "rules" | "departure" | "favorites">,
  ) => void;
  onOpenWifi: () => void;
  onOpenPoi: (poi: P) => void;
  onShowPoiOnMap?: (poi: P) => void;
  /** Temps MapBox depuis le logement (spec 057) ; sinon `poi.travel` (démo). */
  travelTimes?: Record<string, TravelTimeValues> | null;
  /** Spec 055 : ligne « Se déplacer » vers les transports du guide. */
  transportEntry?: React.ReactNode;
}) {
  const { locale, messages: m } = useGuideI18n();
  // Spec 061 : « Bienvenue au 305 » (grammaire française) / « Welcome to Le 305 ».
  const welcome = locale === "fr" ? splitWelcome(lodging.name) : { lead: m.home.welcomeLead, name: lodging.name };
  // Carrousel : sans urgences ni mobilité, avec un temps réel ou à défaut une
  // distance à vol d'oiseau depuis un logement localisé (specs 054 / 057).
  const featured = pois
    .filter((poi) => !STAY_HOME_EXCLUDED_CATEGORIES.has(poi.category.slug))
    .map((poi) => {
      const travel = primaryTravel(travelTimes?.[poi.id] ?? poi.travel);
      if (travel)
        return {
          poi,
          display: {
            ...poi,
            distanceLabel: travel.label,
            distanceMode: travel.mode,
          },
        };
      if (lodging.locationPrecise) {
        const meters = haversineMeters(
          lodging.latitude,
          lodging.longitude,
          poi.latitude,
          poi.longitude,
        );
        return {
          poi,
          display: {
            ...poi,
            distanceLabel: formatDistanceMeters(meters, locale),
            distanceMode: "crow" as const,
          },
        };
      }
      return { poi, display: poi };
    });
  const stats = [
    lodging.stats.guests !== null
      ? {
          value: String(lodging.stats.guests),
          label: m.home.stats.guests,
          icon: UsersRound,
        }
      : null,
    lodging.stats.bedrooms !== null
      ? {
          value: String(lodging.stats.bedrooms),
          label: m.home.stats.bedrooms,
          icon: BedDouble,
        }
      : null,
    lodging.stats.surfaceM2 !== null
      ? { value: `${lodging.stats.surfaceM2} m²`, label: m.home.stats.surface, icon: null }
      : null,
  ].filter(
    (stat): stat is { value: string; label: string; icon: LucideIcon | null } =>
      stat !== null,
  );

  return (
    <div className="min-h-full bg-white pb-[120px]">
      <section className="relative mx-5 mt-4 h-[300px] overflow-hidden rounded-[28px] bg-white text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={lodging.coverImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* Spec 084 AC-02 : titre lisible même sur une photo claire (voile léger + ombre du texte). */}
        <div data-testid="guide-hero-overlay" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,17,17,0)_20%,rgba(17,17,17,0.35)_50%)]" />
        {/* <span className="absolute left-5 top-6 rounded-full bg-[#DB2777] px-3 py-[7px] text-[11px] font-semibold uppercase tracking-[0.12em]">
          Votre guide de séjour
        </span> */}
        <div
          data-testid="guide-hero-title"
          className={`absolute inset-x-5 [text-shadow:0_1px_10px_rgba(0,0,0,0.35)] ${stats.length > 0 ? "bottom-[96px]" : "bottom-6"}`}
        >
          <h1>
            <span className="block text-[15px] font-bold">
              {welcome.lead}
            </span>{" "}
            <span className="mt-1 block  text-[52px] font-medium  leading-[0.95] tracking-[-0.04em]">
              {welcome.name}
            </span>
          </h1>
          <p className="mt-2 text-[15px] font-extrabold text-white/80">{lodging.city}</p>
        </div>
        {stats.length > 0 && (
          <dl
            data-testid="guide-stay-stats"
            className="absolute inset-x-[14px] bottom-[14px] grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`,
            }}
          >
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-row-reverse items-center justify-center gap-2 rounded-2xl bg-[rgba(17,17,17,0.3)] p-3 text-center"
              >
                <dt className="text-[11px] text-white/70">
                  <span className="sr-only">{stat.label}</span>
                  {stat.icon && (
                    <stat.icon
                      aria-hidden="true"
                      className="h-4 w-4"
                      strokeWidth={2}
                    />
                  )}
                </dt>
                <dd className="text-[18px] font-semibold">{stat.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {/* Vidéo de présentation saisie par l'Owner (spec 044), conservée sous les tuiles. */}
      {lodging.presentationVideoUrl ? (
        <div className="mx-5 mt-2.5">
          <GuideLodgingVideoButton
            url={lodging.presentationVideoUrl}
            orientation={lodging.presentationVideoOrientation}
          />
        </div>
      ) : null}

      <section
        className="mx-5 mt-3.5 grid grid-cols-2 gap-2.5"
        aria-label={m.home.stayInfo}
      >
        <StayTile
          icon={LogIn}
          title={m.home.arrival}
          subtitle={m.home.arrivalFrom(formatGuideHour(lodging.checkIn, locale))}
          dark
          onClick={() => onNavigate("arrival")}
        />
        <StayTile
          icon={Wifi}
          title={m.home.wifi}
          subtitle={m.home.wifiPassword}
          onClick={onOpenWifi}
        />
        <StayTile
          icon={BookOpen}
          title={m.home.houseGuide}
          subtitle={m.home.houseGuideSubtitle}
          onClick={() => onNavigate("rules")}
        />
        {/*
          Décision PO du 2026-12-11 : la tuile « Départ » est retirée de l'accueil
          et remplacée par « Sortir », qui ouvre les Coups de cœur.
          Seule la tuile disparaît : l'écran Départ (GuideDepartureView, checklist,
          signal « Je suis parti·e ») reste dans le code mais n'est plus accessible
          depuis cet écran. Ancienne tuile, pour la remettre si besoin :
            <StayTile icon={LogOut} title={m.home.departure}
              subtitle={m.home.departureProgress(departureDone, departureTotal)}
              onClick={() => onNavigate("departure")} />
          Écart avec la spec 054 (AC-01, 4 tuiles dont Départ) : à reporter dans la spec.
        */}
        <StayTile
          icon={Heart}
          title={m.home.goingOut}
          subtitle={m.home.goingOutSubtitle}
          onClick={() => onNavigate("favorites")}
        />
      </section>

      {transportEntry ? (
        <div className="mx-5 mt-2.5">{transportEntry}</div>
      ) : null}

      {featured.length > 0 && (
        <section aria-label={m.nav.favorites} className="mx-4 px-2 py-4">
          <div className="no-scrollbar -mr-4 mt-2 flex snap-x gap-3 overflow-x-auto pr-4 pb-1">
            {featured.map(({ poi, display }) => (
              <div key={poi.id} className="w-[160px] shrink-0 snap-start">
                <GuideFavoriteBentoCard
                  poi={display}
                  variant="compact"
                  onSelectPoi={() => onOpenPoi(poi)}
                  onShowOnMap={() =>
                    onShowPoiOnMap ? onShowPoiOnMap(poi) : onOpenPoi(poi)
                  }
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function StayTile({
  icon: Icon,
  title,
  subtitle,
  dark = false,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  dark?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${title} — ${subtitle}`}
      className={`flex h-[76px] w-full items-center gap-2.5 rounded-[22px] p-3 text-left tracking-[-0.025em] shadow-md transition-[transform,box-shadow] duration-200 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DB2777] active:scale-[0.98] ${
        dark
          ? "bg-[linear-gradient(135deg,#202d3d,#263546)] text-white"
          : "bg-white text-[#202b3a]"
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] ${
          dark ? "bg-white/15" : ""
        }`}
      >
        <Icon
          className={`h-7 w-7 stroke-1 ${dark ? "text-[#EC3186]" : "text-[#202b3a]"}`}
          strokeWidth={1}
          aria-hidden="true"
        />
      </span>

      <span className="flex min-w-0 flex-col items-start gap-1">
        <span className="text-[15px] font-bold leading-tight">
          {title}
        </span>
        <span
          className={`text-[11px] leading-[1.3] ${
            dark ? "text-[#B6C0CE]" : "text-[#747F92]"
          }`}
        >
          {subtitle}
        </span>
      </span>
    </button>
  );
}
