import { Link } from "@tanstack/react-router";
import { imageUrl } from "@/lib/image-url";
import { initials } from "@/lib/utils";

/** Personne en rond (distribution, résultats de recherche) : photo ou initiales, nom, sous-titre. */
export function PersonTile({
  id,
  name,
  photo,
  subtitle,
}: {
  id?: number;
  name: string;
  photo?: string;
  subtitle?: string;
}) {
  const body = (
    <>
      <span className="mx-auto block size-[84px] overflow-hidden rounded-full bg-elevated transition-transform duration-[var(--motion-quick)] group-hover:scale-[1.04] sm:size-24">
        {photo ? (
          <img
            src={imageUrl(photo)}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-[20px] font-medium text-muted">
            {initials(name)}
          </span>
        )}
      </span>
      <span className="mt-2.5 line-clamp-2 block text-[14px] leading-tight font-medium">
        {name}
      </span>
      {subtitle ? (
        <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted">{subtitle}</span>
      ) : null}
    </>
  );
  return (
    <li className="w-[104px] shrink-0 text-center sm:w-[120px]">
      {id ? (
        <Link
          to="/person/$id"
          params={{ id: String(id) }}
          search={{ name }}
          className="group block rounded-card focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:outline-none"
          aria-label={`${name}${subtitle ? `, ${subtitle}` : ""} : voir sa filmographie`}
        >
          {body}
        </Link>
      ) : (
        <div>{body}</div>
      )}
    </li>
  );
}
