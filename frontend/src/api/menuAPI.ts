import type { MenuDTO } from "../dto/MenuDTO";
import { requestJSON } from "./request";

export function getMenus(): Promise<MenuDTO[]> {
  return requestJSON<MenuDTO[]>("/menus");
}

export function createMenu(content: string): Promise<MenuDTO> {
  return requestJSON<MenuDTO>("/menus", "POST", { content });
}
