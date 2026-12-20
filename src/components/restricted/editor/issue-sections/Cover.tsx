import React from "react";
import CardMedia from "@mui/material/CardMedia";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Box from "@mui/material/Box";
import DeleteIcon from "@mui/icons-material/Delete";
import { alpha } from "@mui/material/styles";

type CoverInput = { __typename?: string; url?: string } | string | null | undefined;

interface CoverProps {
  isDesktop?: boolean;
  cover?: CoverInput;
  onDelete?: () => void;
}

function createPreview(file: CoverInput) {
  if (!file || file === "") return "/nocover.png";

  if (
    typeof file === "object" &&
    "__typename" in file &&
    file.__typename === "Cover" &&
    typeof file.url === "string"
  ) {
    return file.url;
  }

  if (typeof file === "string") return file;

  return "/nocover.png";
}

const Cover = React.memo(function Cover(props: Readonly<CoverProps>) {
  const [isCoverOpen, setIsCoverOpen] = React.useState(false);
  const previewSrc = createPreview(props.cover);

  return (
    <Box sx={{ width: props.isDesktop ? "50%" : "100%", position: "relative" }}>
      <CardMedia
        image={previewSrc}
        title="Cover Vorschau"
        sx={{
          width: "100%",
          aspectRatio: "1 / 1",
          borderRadius: 1,
          cursor: "pointer",
          backgroundSize: "cover",
        }}
        onClick={() => setIsCoverOpen((prev) => !prev)}
      />

      <Dialog open={isCoverOpen} onClose={() => setIsCoverOpen(false)} maxWidth="md">
        <Box component="img" src={previewSrc} alt="Cover Vorschau" sx={{ maxWidth: "100%" }} />
      </Dialog>

      {props.onDelete ? (
        <IconButton
          aria-label="Entfernen"
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            bgcolor: (theme) =>
              alpha(theme.palette.background.paper, theme.palette.mode === "dark" ? 0.7 : 0.82),
            "&:hover": {
              bgcolor: (theme) =>
                alpha(theme.palette.background.paper, theme.palette.mode === "dark" ? 0.9 : 0.95),
            },
          }}
          onClick={props.onDelete}
        >
          <DeleteIcon />
        </IconButton>
      ) : null}
    </Box>
  );
});

export default Cover;
