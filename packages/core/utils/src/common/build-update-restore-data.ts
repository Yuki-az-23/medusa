import { isDefined } from "./is-defined"
import { isObject } from "./is-object"

/**
 * Prepares the previous state of a record so that its metadata can be written back
 * by a step's compensation.
 *
 * Modules merge the metadata they receive into the stored metadata, so writing the
 * previous metadata back doesn't remove the keys that the update added. This function
 * sets these keys to an empty string, which removes them. See `mergeMetadata`.
 *
 * Don't use it for the records whose module replaces the metadata instead of merging it
 * (stores, product categories, and product options), as the empty strings would be stored.
 *
 * @param previous - The record as it was before the update.
 * @param update - The data the record is updated with.
 * @returns The record to pass to the module's update method to restore its metadata.
 */
export function withRestorableMetadata<T extends object>(
  previous: T,
  update: object | undefined
): T {
  const previousMetadata = (previous as Record<string, any>).metadata
  const updateMetadata = (update as Record<string, any> | undefined)?.metadata

  // Previous metadata that is `null` resets the column, there is nothing to clear
  if (!isObject(previousMetadata) || !isObject(updateMetadata)) {
    return previous
  }

  const addedKeys = Object.keys(updateMetadata).filter(
    (key) => !(key in previousMetadata)
  )

  return {
    ...previous,
    metadata: {
      ...previousMetadata,
      ...Object.fromEntries(addedKeys.map((key) => [key, ""])),
    },
  }
}

/**
 * Builds the data that a step's compensation passes to a module's update method to
 * restore a record. It only has the record's ID and the fields that the update sets.
 *
 * Fields that aren't in the previous record are omitted rather than set to `undefined`,
 * since the data layer persists `undefined` as `null`, or throws if the column is required.
 *
 * @param previous - The record as it was before the update.
 * @param update - The data the record is updated with.
 * @returns The data that restores the record.
 *
 * @example
 * const [previous] = await service.listCustomers(selector, { select, relations })
 * const customers = await service.updateCustomers(selector, update)
 *
 * return new StepResponse(customers, buildUpdateRestoreData(previous, update))
 */
export function buildUpdateRestoreData<T extends { id: string }>(
  previous: T,
  update: object
): Pick<T, "id"> & Partial<T> {
  const restorable = withRestorableMetadata(previous, update)
  const restoreData: Pick<T, "id"> & Partial<T> = { id: previous.id } as any

  for (const key of Object.keys(update)) {
    if (isDefined(restorable[key])) {
      restoreData[key] = restorable[key]
    }
  }

  return restoreData
}
