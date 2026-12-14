/**
 * Author shown on every limetry.com blog post.
 */

/**
 * Byline details for a blog post author.
 */
export interface BlogAuthor {
  name: string
  role: string
  /**
   * Square photo served from `public/`.
   */
  photo: string
  /**
   * Absolute URL of the author's bio page.
   */
  bioUrl: string
}

/**
 * Jeremy Davidson, who writes the Limetry blog.
 */
export const BLOG_AUTHOR: BlogAuthor = {
  name: "Jeremy Davidson",
  role: "Founder and Software Engineer",
  photo: "/people/jeremy-davidson-orangejacket.webp",
  bioUrl: "https://www.crossingcontour.com/founder",
}
