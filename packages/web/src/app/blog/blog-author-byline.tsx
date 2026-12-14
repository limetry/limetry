/**
 * Author byline for blog posts: photo, name linked to the author's bio, and role.
 */

import { BLOG_AUTHOR } from "@/lib/blog-author"

/**
 * Renders the blog author's photo, linked name, and role.
 *
 * @returns Byline block.
 */
export function BlogAuthorByline(): React.JSX.Element {
  const { name, role, photo, bioUrl } = BLOG_AUTHOR
  return (
    <div className="mt-4 flex items-center gap-3">
      <a href={bioUrl} tabIndex={-1} aria-hidden="true" className="shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- static export serves images unoptimized */}
        <img
          src={photo}
          alt=""
          width={44}
          height={44}
          className="size-11 rounded-full border border-border object-cover object-[center_20%]"
        />
      </a>
      <div className="text-sm leading-snug">
        <p className="text-foreground">
          By{" "}
          <a
            href={bioUrl}
            rel="author"
            className="
              font-semibold underline underline-offset-4
              hover:text-primary
            "
          >
            {name}
          </a>
        </p>
        <p className="text-muted-foreground">{role}</p>
      </div>
    </div>
  )
}
