import {
  FulfillmentTypes,
  FulfillmentWorkflow,
  IFulfillmentModuleService,
} from "@medusajs/framework/types"
import {
  Modules,
  buildUpdateRestoreData,
  getSelectsAndRelationsFromObjectArray,
} from "@medusajs/framework/utils"
import { StepResponse, createStep } from "@medusajs/framework/workflows-sdk"

// Updating the labels deletes the ones that aren't in the update, so restoring them
// requires all of their fields, not only the updated ones.
const labelFields = [
  "labels.id",
  "labels.tracking_number",
  "labels.tracking_url",
  "labels.label_url",
  "labels.created_at",
]

export const updateFulfillmentStepId = "update-fulfillment"
/**
 * This step updates a fulfillment.
 *
 * @example
 * const data = updateFulfillmentStep({
 *   id: "ful_123",
 *   delivered_at: new Date(),
 * })
 */
export const updateFulfillmentStep = createStep(
  updateFulfillmentStepId,
  async (
    input: FulfillmentWorkflow.UpdateFulfillmentWorkflowInput &
      Pick<FulfillmentTypes.UpdateFulfillmentDTO, "labels">,
    { container }
  ) => {
    const { id, ...data } = input

    const service = container.resolve<IFulfillmentModuleService>(
      Modules.FULFILLMENT
    )

    const { labels, ...fields } = data
    const { selects, relations } = getSelectsAndRelationsFromObjectArray(
      [fields],
      { objectFields: ["data"], requiredFields: ["id"] }
    )

    if (labels) {
      selects.push(...labelFields)
      relations.push("labels")
    }

    const fulfillment = await service.retrieveFulfillment(id, {
      select: selects,
      relations,
    })

    const updated = await service.updateFulfillment(id, data)

    return new StepResponse(updated, buildUpdateRestoreData(fulfillment, data))
  },
  async (fulfillment, { container }) => {
    if (!fulfillment) {
      return
    }

    const service = container.resolve<IFulfillmentModuleService>(
      Modules.FULFILLMENT
    )
    const { id, ...data } = fulfillment

    await service.updateFulfillment(id, data)
  }
)
