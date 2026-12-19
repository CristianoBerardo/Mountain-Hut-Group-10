import { pool } from "../connections/PostgreSQL/database";
import { MenuDTO } from "../models/dto/MenuDTO";
import { throwRepositoryError } from "./utils/repositoryErrors";
export class MenuRepository {
  // Retrieve all the menus created
  async getMenus(): Promise<MenuDTO[]> {
    try {
      const result = await pool.query<MenuDTO>(
        `SELECT id, content, created_at
            FROM menu
            ORDER BY created_at DESC, id ASC`,
      );

      return result.rows as MenuDTO[];
    } catch (error) {
      return throwRepositoryError(error, "Unable to retrieve menus.");
    }
  }

  // Create a new menu - an edit generates a new menu too
  async createMenu(content: string): Promise<MenuDTO> {
    try {
      const result = await pool.query<MenuDTO>(
        `INSERT INTO menu (content)
            VALUES ($1)
            RETURNING id, content, created_at`,
        [content],
      );

      return result.rows[0] as MenuDTO;
    } catch (error) {
      return throwRepositoryError(error, "Unable to create the menu.");
    }
  }
}
