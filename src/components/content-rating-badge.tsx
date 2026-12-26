import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  Brain,
  Flame,
  Ghost,
  HeartOff,
  MessageSquareWarning,
  ShieldAlert,
  Skull,
  Swords,
  Wine
} from 'lucide-react';
import {
  RATING_VISUALS,
  classifyContent,
  getRatingCopy,
  type ContentRatingInput,
  type ContentWarningKey
} from '@/lib/content-rating';

function isHentaiEntry(input: Pick<ContentRatingInput, 'isAdult' | 'genres'>): boolean {
  return Boolean(input.genres?.some((g) => g.toLowerCase() === 'hentai'));
}

function WarningIcon({ kind, className }: { kind: ContentWarningKey; className?: string }) {
  const cls = className || 'h-3.5 w-3.5 shrink-0';
  switch (kind) {
    case 'explicitSex':
    case 'nudity':
      return <AlertOctagon className={cls} aria-hidden="true" />;
    case 'sexualViolence':
      return <Ban className={cls} aria-hidden="true" />;
    case 'ecchi':
      return <Flame className={cls} aria-hidden="true" />;
    case 'gore':
      return <Skull className={cls} aria-hidden="true" />;
    case 'violence':
      return <Swords className={cls} aria-hidden="true" />;
    case 'horror':
      return <Ghost className={cls} aria-hidden="true" />;
    case 'psychological':
      return <Brain className={cls} aria-hidden="true" />;
    case 'selfHarm':
      return <HeartOff className={cls} aria-hidden="true" />;
    case 'drugs':
      return <Wine className={cls} aria-hidden="true" />;
    case 'crime':
      return <ShieldAlert className={cls} aria-hidden="true" />;
    case 'language':
      return <MessageSquareWarning className={cls} aria-hidden="true" />;
    case 'darkThemes':
    default:
      return <AlertTriangle className={cls} aria-hidden="true" />;
  }
}

export function ContentRatingBadge({
  isAdult,
  genres,
  tags,
  locale,
  size = 'sm',
  className = ''
}: ContentRatingInput & {
  locale?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (isHentaiEntry({ isAdult, genres })) return null;
  const result = classifyContent({ isAdult, genres, tags });
  const visual = RATING_VISUALS[result.rating];
  const copy = getRatingCopy(locale);
  const warningsText = result.warnings.map((w) => copy.warnings[w]).join(', ');
  const tooltip = warningsText
    ? `${copy.ageDesc[result.rating]} — ${copy.mayContain} ${warningsText}`
    : copy.ageDesc[result.rating];

  const sizeClass =
    size === 'xs'
      ? 'h-5 w-5 rounded px-0.5 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 rounded-xl px-1 text-xl'
        : size === 'md'
          ? 'h-6 w-6 rounded-md px-0.5 text-xs'
          : 'h-[22px] w-[22px] rounded-md px-0.5 text-[11px]';

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      className={`inline-flex shrink-0 items-center justify-center font-sans font-black leading-none tracking-tight shadow-md ${visual.badgeClass} ${sizeClass} ${className}`}
    >
      {visual.label}
    </span>
  );
}

export function ContentAdvisoryBanner({
  isAdult,
  genres,
  tags,
  locale,
  compact = false,
  className = ''
}: ContentRatingInput & {
  locale?: string;
  compact?: boolean;
  className?: string;
}) {
  if (isHentaiEntry({ isAdult, genres })) return null;
  const result = classifyContent({ isAdult, genres, tags });
  const visual = RATING_VISUALS[result.rating];
  const copy = getRatingCopy(locale);

  if (compact) {
    return (
      <div
        role="region"
        aria-label={copy.heading}
        className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs ${visual.accentBorderClass} ${visual.surfaceClass} ${className}`}
      >
        <ContentRatingBadge
          isAdult={isAdult}
          genres={genres}
          tags={tags}
          locale={locale}
          size="sm"
        />
        <span className="font-semibold text-text">{copy.ageDesc[result.rating]}</span>
        {result.warnings.length > 0 && (
          <>
            <span aria-hidden="true" className="text-muted">·</span>
            <span className="text-muted">{copy.mayContain}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {result.warnings.slice(0, 5).map((w) => (
                <span
                  key={w}
                  className="inline-flex items-center gap-1 rounded-md border border-line/20 bg-bg/65 px-2 py-0.5 text-[11px] font-medium text-text/90"
                >
                  <WarningIcon kind={w} className="h-3 w-3 shrink-0 opacity-85" />
                  <span>{copy.warnings[w]}</span>
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <section
      role="region"
      aria-label={copy.heading}
      className={`rounded-2xl border p-3.5 backdrop-blur-sm md:p-4 ${visual.accentBorderClass} ${visual.surfaceClass} ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="flex shrink-0 items-center gap-3">
          <ContentRatingBadge
            isAdult={isAdult}
            genres={genres}
            tags={tags}
            locale={locale}
            size="lg"
          />
          <div className="sm:hidden">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              {copy.heading}
            </p>
            <p className="text-sm font-semibold text-text">{copy.ageDesc[result.rating]}</p>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="hidden sm:block">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              {copy.heading}
            </p>
            <p className="text-sm font-semibold text-text">{copy.ageDesc[result.rating]}</p>
          </div>

          {result.warnings.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="me-1 text-xs font-medium text-muted">{copy.mayContain}</span>
              {result.warnings.map((w) => (
                <span
                  key={w}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line/20 bg-bg/70 px-2.5 py-1 text-xs font-medium text-text/90"
                >
                  <WarningIcon kind={w} className="h-3.5 w-3.5 shrink-0 opacity-85" />
                  <span>{copy.warnings[w]}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">{copy.noWarnings}</p>
          )}

          <p className="text-[11px] leading-snug text-muted/85">
            {result.hasDetailedTags ? copy.disclaimer : copy.genreOnlyNote}
          </p>
        </div>
      </div>
    </section>
  );
}
