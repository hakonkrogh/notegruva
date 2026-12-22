import { describe, expect, it } from "vitest"
import { nextSetUrl, readNextSetUrl, reviewHref, startsReview, withLeft, withoutReviewParam } from "./next-set-model"

const paramsOf = (path: string) => new URL(path, "https://app.example").searchParams

describe("the question for the next set", () => {
  it("reads back what was asked", () => {
    const query = { after: "a", left: ["b", "c"], sort: "newest" as const }
    expect(readNextSetUrl(paramsOf(nextSetUrl(query)))).toEqual(query)
    const first = { after: "a", left: [], sort: "closest" as const }
    expect(readNextSetUrl(paramsOf(nextSetUrl(first)))).toEqual(first)
  })

  it("needs the set that is left, and takes the default order for an unknown one", () => {
    expect(readNextSetUrl(new URLSearchParams("sort=pages"))).toBeNull()
    expect(readNextSetUrl(new URLSearchParams("after=a&sort=nonsense"))?.sort).toBe("closest")
  })
})

describe("sets left in this tab", () => {
  it("keeps the last one left last, once", () => {
    expect(withLeft(["a", "b"], "c")).toEqual(["a", "b", "c"])
    expect(withLeft(["a", "b", "c"], "a")).toEqual(["b", "c", "a"])
  })

  it("does not grow for ever", () => {
    const many = Array.from({ length: 150 }, (_, i) => `set${i}`)
    const kept = many.reduce<string[]>(withLeft, [])
    expect(kept).toHaveLength(100)
    expect(kept.at(-1)).toBe("set149")
  })
})

describe("the address that opens the review", () => {
  it("is taken back out of the address, and nothing else is", () => {
    const href = `https://app.example${reviewHref("a", "m5x1")}`
    expect(startsReview(new URL(href).searchParams)).toBe(true)
    expect(withoutReviewParam(href)).toBe("/notesett/a")
    expect(withoutReviewParam(`${href}&fane=alt#side`)).toBe("/notesett/a?fane=alt#side")
    expect(startsReview(paramsOf("/notesett/a"))).toBe(false)
  })
})
