import { BrowserRouter, Route, Routes } from "react-router";
import { BOARD_ROUTE_PREFIX } from "@collaboard/shared";
import { Toaster } from "@/components/ui/sonner";
import { HomePage } from "./pages/HomePage";
import { BoardPage } from "./pages/BoardPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path={`${BOARD_ROUTE_PREFIX}/:boardId`}
          element={<BoardPage />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Toaster position="bottom-right" />
    </BrowserRouter>
  );
}
