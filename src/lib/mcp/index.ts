import { defineMcp } from "@lovable.dev/mcp-js";
import searchShops from "./tools/search-shops";
import getShop from "./tools/get-shop";
import listCategories from "./tools/list-categories";
import getBusTimetable from "./tools/get-bus-timetable";

export default defineMcp({
  name: "muktainagar-daily-mcp",
  title: "Muktainagar Daily MCP",
  version: "0.1.0",
  instructions:
    "Read-only tools for the Muktainagar Daily directory. Use `search_shops` and `get_shop` to look up local businesses, `list_categories` to enumerate categories, and `get_bus_timetable` for bus departure times.",
  tools: [searchShops, getShop, listCategories, getBusTimetable],
});
