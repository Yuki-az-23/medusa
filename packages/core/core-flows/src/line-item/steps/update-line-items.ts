import {
  ICartModuleService,
  UpdateLineItemDTO,
  UpdateLineItemWithSelectorDTO,
} from "@medusajs/framework/types"
import {
  Modules,
  getSelectsAndRelationsFromObjectArray,
  promiseAll,
  buildUpdateRestoreData,
} from "@medusajs/framework/utils"
import { StepResponse, createStep } from "@medusajs/framework/workflows-sdk"

export const updateLineItemsStepWithSelectorId =
  "update-line-items-with-selector"
/**
 * This step updates line items.
 *
 * @example
 * const data = updateLineItemsStepWithSelector({
 *   selector: {
 *     cart_id: "cart_123"
 *   },
 *   data: {
 *     quantity: 1
 *   }
 * })
 */
export const updateLineItemsStepWithSelector = createStep(
  updateLineItemsStepWithSelectorId,
  async (input: UpdateLineItemWithSelectorDTO, { container }) => {
    const service = container.resolve<ICartModuleService>(Modules.CART)

    const { selects, relations } = getSelectsAndRelationsFromObjectArray([
      input.data,
    ])

    const itemsBefore = await service.listLineItems(input.selector, {
      select: selects,
      relations,
    })

    const items = await service.updateLineItems(input.selector, input.data)

    return new StepResponse(
      items,
      itemsBefore.map((prev) => buildUpdateRestoreData(prev, input.data))
    )
  },
  async (itemsBefore, { container }) => {
    if (!itemsBefore) {
      return
    }

    const service = container.resolve<ICartModuleService>(Modules.CART)

    await promiseAll(
      itemsBefore.map(({ id, ...data }) =>
        service.updateLineItems(id, data as UpdateLineItemDTO)
      )
    )
  }
)
