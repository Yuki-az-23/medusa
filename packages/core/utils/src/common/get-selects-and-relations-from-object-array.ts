import { deduplicate } from "./deduplicate"
import { isObject } from "./is-object"

// JSON columns that are selected as a whole. Paths inside of them can't be selected
const JSON_FIELDS = ["metadata"]

// Raw big number values, for example `{ value: "10", precision: 20 }`
const isRawBigNumber = (value: object) =>
  "value" in value && "precision" in value

export function getSelectsAndRelationsFromObjectArray(
  dataArray: object[],
  options?: {
    objectFields?: string[]
    requiredFields?: string[]
  },
  prefix?: string
): {
  selects: string[]
  relations: string[]
} {
  const selects: string[] = []
  const relations: string[] = []
  const { objectFields, requiredFields } = options ?? {}

  for (const data of dataArray) {
    for (const [key, value] of Object.entries(data)) {
      const isField =
        JSON_FIELDS.includes(key) ||
        (isObject(value) &&
          (objectFields?.includes(key) || isRawBigNumber(value)))

      if (isField) {
        selects.push(setKey(key, prefix))
      } else if (isObject(value)) {
        const res = getSelectsAndRelationsFromObjectArray(
          [value],
          options,
          setKey(key, prefix)
        )
        selects.push(...res.selects)

        relations.push(setKey(key, prefix))
        relations.push(...res.relations)
      } else if (Array.isArray(value)) {
        const res = getSelectsAndRelationsFromObjectArray(
          value,
          options,
          setKey(key, prefix)
        )
        selects.push(...res.selects)

        relations.push(setKey(key, prefix))
        relations.push(...res.relations)
      } else {
        selects.push(setKey(key, prefix))
      }
    }
  }

  const uniqueSelects: string[] = deduplicate([
    ...selects,
    ...(requiredFields ?? []),
  ])
  const uniqueRelations: string[] = deduplicate(relations)

  return {
    selects: uniqueSelects,
    relations: uniqueRelations,
  }
}

function setKey(key: string, prefix?: string) {
  if (prefix) {
    return `${prefix}.${key}`
  } else {
    return key
  }
}
