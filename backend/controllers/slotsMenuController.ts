import { NextFunction, Request, Response } from "express";
import { InvalidRequestError } from "../errors/AppError";
import { UpdateSlotMenuDTO } from "../models/dto/SlotMenuDTO";
import { SlotsMenuRepository } from "../repository/SlotsMenuRepository";
import { validateMenuContent } from "../utils/menuContent";
import { requestObject, requiredString } from "../utils/requestValidation";

export class SlotsMenuController {
  private readonly slotsMenuRepository: SlotsMenuRepository;

  constructor() {
    this.slotsMenuRepository = new SlotsMenuRepository();
  }

  // MH10 - Menus
  async getSlotMenu(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const meal_slot_id = requiredString(req.params.id, "meal_slot_id");

      const menu = await this.slotsMenuRepository.getSlotMenu(meal_slot_id);
      res.status(200).json(menu);
    } catch (error) {
      next(error);
    }
  }

  async assignMenuToSlot(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const meal_slot_id = requiredString(req.params.id, "meal_slot_id");

      const body = requestObject(req.body);
      const menu_id = requiredString(body.menu_id, "menu_id");

      const assignment = await this.slotsMenuRepository.assignMenuToSlot(
        menu_id,
        meal_slot_id,
      );

      res.status(201).json(assignment);
    } catch (error) {
      next(error);
    }
  }

  async updateSlotMenu(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const meal_slot_id = requiredString(req.params.id, "meal_slot_id");
      const body = requestObject(req.body);
      const hasMenuId = Object.hasOwn(body, "menu_id");
      const hasContent = Object.hasOwn(body, "content");
      if (hasMenuId === hasContent) {
        throw new InvalidRequestError(
          "Provide exactly one of menu_id or content.",
        );
      }

      const update: UpdateSlotMenuDTO = hasMenuId
        ? { menu_id: requiredString(body.menu_id, "menu_id") }
        : { content: validateMenuContent(body.content) };
      const assignment = await this.slotsMenuRepository.updateSlotMenu(
        update,
        meal_slot_id,
      );
      res.status(200).json(assignment);
    } catch (error) {
      next(error);
    }
  }

  async removeMenuFromSlot(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const meal_slot_id = requiredString(req.params.id, "meal_slot_id");
      await this.slotsMenuRepository.removeMenuFromSlot(meal_slot_id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
