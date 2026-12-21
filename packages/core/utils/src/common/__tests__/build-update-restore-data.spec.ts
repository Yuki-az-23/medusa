import {
  buildUpdateRestoreData,
  withRestorableMetadata,
} from "../build-update-restore-data"

describe("withRestorableMetadata", () => {
  it("clears the keys the update adds and keeps the previous ones", () => {
    expect(
      withRestorableMetadata(
        { id: "1", metadata: { k: "v", other: "keep" } },
        { metadata: { k: "changed", added: "x" } }
      )
    ).toEqual({ id: "1", metadata: { k: "v", other: "keep", added: "" } })
  })

  it("clears the added keys when the previous metadata is empty", () => {
    expect(
      withRestorableMetadata(
        { id: "1", metadata: {} },
        { metadata: { added: "x" } }
      )
    ).toEqual({ id: "1", metadata: { added: "" } })
  })

  it("keeps null metadata, which resets the column", () => {
    const previous = { id: "1", metadata: null }
    expect(
      withRestorableMetadata(previous, { metadata: { added: "x" } })
    ).toEqual(previous)
  })

  it("returns the previous record when the update doesn't set metadata", () => {
    const previous = { id: "1", metadata: { k: "v" } }
    expect(withRestorableMetadata(previous, { name: "x" })).toBe(previous)
    expect(withRestorableMetadata(previous, { metadata: null })).toBe(previous)
    expect(withRestorableMetadata(previous, undefined)).toBe(previous)
  })

  it("doesn't mutate the previous record", () => {
    const previous = { id: "1", metadata: { k: "v" } }
    withRestorableMetadata(previous, { metadata: { added: "x" } })
    expect(previous).toEqual({ id: "1", metadata: { k: "v" } })
  })
})

describe("buildUpdateRestoreData", () => {
  it("only keeps the ID and the fields the update sets", () => {
    expect(
      buildUpdateRestoreData(
        { id: "1", name: "before", description: null, other: "x" },
        { name: "after", description: "after" }
      )
    ).toEqual({ id: "1", name: "before", description: null })
  })

  it("omits fields that are missing or undefined in the previous record", () => {
    const data = buildUpdateRestoreData(
      { id: "1", name: undefined },
      { name: "after", not_a_column: true }
    )
    expect(Object.keys(data)).toEqual(["id"])
  })

  it("clears added metadata keys", () => {
    expect(
      buildUpdateRestoreData(
        { id: "1", name: "x", metadata: { k: "v" } },
        { metadata: { added: "x" } }
      )
    ).toEqual({ id: "1", metadata: { k: "v", added: "" } })
  })
})
