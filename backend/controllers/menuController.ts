import { NextFunction, Request, Response } from "express";
import { MenuRepository } from "../repository/MenuRepository";
import { requestObject, requiredString } from "../utils/requestValidation";
export class MenuController {
  private readonly menuRepository: MenuRepository;

  constructor() {
    this.menuRepository = new MenuRepository();
  }

  async getMenus(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const menus = await this.menuRepository.getMenus();
      res.status(200).json(menus);
    } catch (error) {
      next(error);
    }
  }

  async createMenu(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = requestObject(req.body);
      const content = requiredString(body.content, "content");

      const menu = await this.menuRepository.createMenu(content);
      res.status(201).json(menu);
    } catch (error) {
      next(error);
    }
  }
}
