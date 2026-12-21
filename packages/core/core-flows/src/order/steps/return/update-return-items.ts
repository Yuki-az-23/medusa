import {
  Modules,
  getSelectsAndRelationsFromObjectArray,
  buildUpdateRestoreData,
} from "@medusajs/framework/utils"
import { StepResponse, createStep } from "@medusajs/framework/workflows-sdk"

/**
 * The details of updating the return items.
 */
export type UpdateReturnItemBySelector = {
  /**
   * The ID of the return item to update.
   */
  id: string
  /**
   * The data to update in the return item.
   */
  [key: string]: any
}[]

export const updateReturnItemsStepId = "update-return-items"
/**
 * This step updates return items.
 *
 * @example
 * const data = updateReturnItemsStep([
 *   {
 *     id: "orli_123",
 *     quantity: 2
 *   }
 * ])
 */
export const updateReturnItemsStep = createStep(
  updateReturnItemsStepId,
  async (data: UpdateReturnItemBySelector, { container }) => {
    const service = container.resolve(Modules.ORDER) as any

    const { selects, relations } = getSelectsAndRelationsFromObjectArray(data, {
      objectFields: ["metadata"],
    })
    const dataBeforeUpdate = await service.listReturnItems(
      { id: data.map((d) => d.id) },
      { relations, select: selects }
    )

    const updated = await service.updateReturnItems(data)

    const updatesById = new Map(data.map((d) => [d.id, d]))

    return new StepResponse(
      updated,
      dataBeforeUpdate.map((prev) =>
        buildUpdateRestoreData(prev, updatesById.get(prev.id) ?? {})
      )
    )
  },
  async (dataBeforeUpdate, { container }) => {
    if (!dataBeforeUpdate?.length) {
      return
    }

    const service = container.resolve(Modules.ORDER) as any

    await service.updateReturnItems(dataBeforeUpdate)
  }
)
