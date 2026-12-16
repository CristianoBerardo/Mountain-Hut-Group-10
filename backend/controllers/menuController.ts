import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { MenuRepository } from "../repository/MenuRepository";

interface PasswordResetTokenPayload extends jwt.JwtPayload {
  uid?: unknown;
  email?: unknown;
  purpose?: unknown;
}

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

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
    } catch (error) {}
  }

  async createMenu(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
    } catch (error) {}
  }
}
