import { createTheme, type MantineColorsTuple } from "@mantine/core";

const forest: MantineColorsTuple = [
  "#edf1e8",
  "#dfe5dc",
  "#cbd6c7",
  "#a9bea7",
  "#8da889",
  "#718b69",
  "#496154",
  "#315440",
  "#254532",
  "#253c31",
];

export const mountainHutTheme = createTheme({
  primaryColor: "forest",
  primaryShade: { light: 7, dark: 7 },
  colors: {
    forest,
  },
  defaultRadius: "sm",
  headings: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: "400",
  },
});
