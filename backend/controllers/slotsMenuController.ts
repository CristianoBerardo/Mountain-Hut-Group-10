import { NextFunction, Request, Response } from "express";
import { SlotsMenuRepository } from "../repository/SlotsMenuRepository";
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
    } catch (error) {
      next(error);
    }
  }
}
