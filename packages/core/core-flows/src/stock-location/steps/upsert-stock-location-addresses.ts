import {
  IStockLocationService,
  UpsertStockLocationAddressInput,
} from "@medusajs/framework/types"
import {
  getSelectsAndRelationsFromObjectArray,
  promiseAll,
  withRestorableMetadata,
} from "@medusajs/framework/utils"
import { StepResponse, createStep } from "@medusajs/framework/workflows-sdk"

import { Modules } from "@medusajs/framework/utils"

/**
 * The data to upsert stock location addresses.
 */
export type UpsertStockLocationAddressesStepInput =
  UpsertStockLocationAddressInput[]

export const upsertStockLocationAddressesStepId =
  "upsert-stock-location-addresses-step"
/**
 * This step upserts stock location addresses matching the specified filters.
 */
export const upsertStockLocationAddressesStep = createStep(
  upsertStockLocationAddressesStepId,
  async (input: UpsertStockLocationAddressInput[], { container }) => {
    const stockLocationService = container.resolve<IStockLocationService>(
      Modules.STOCK_LOCATION
    )

    const stockLocationAddressIds = input.map((i) => i.id!).filter(Boolean)
    const { selects, relations } = getSelectsAndRelationsFromObjectArray(input)

    const dataToUpdate = await stockLocationService.listStockLocationAddresses(
      { id: stockLocationAddressIds },
      { select: selects, relations }
    )

    const updateIds = dataToUpdate.map((du) => du.id)

    const updatedAddresses =
      await stockLocationService.upsertStockLocationAddresses(input)

    const dataToDelete = updatedAddresses.filter(
      (address) => !updateIds.includes(address.id)
    )

    const updatesById = new Map(input.map((i) => [i.id, i]))

    return new StepResponse(updatedAddresses, {
      dataToUpdate: dataToUpdate.map((prev) =>
        withRestorableMetadata(prev, updatesById.get(prev.id))
      ),
      dataToDelete,
    })
  },
  async (revertData, { container }) => {
    if (!revertData) {
      return
    }

    const stockLocationService = container.resolve<IStockLocationService>(
      Modules.STOCK_LOCATION
    )

    const promises: any[] = []

    if (revertData.dataToDelete) {
      promises.push(
        stockLocationService.deleteStockLocationAddresses(
          revertData.dataToDelete.map((d) => d.id!)
        )
      )
    }

    if (revertData.dataToUpdate) {
      promises.push(
        stockLocationService.upsertStockLocationAddresses(
          revertData.dataToUpdate
        )
      )
    }

    await promiseAll(promises)
  }
)
