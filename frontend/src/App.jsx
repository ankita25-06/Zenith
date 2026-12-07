import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext";
import { SubjectsProvider } from "./SubjectsContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Library from "./pages/Library";
import Subject from "./pages/Subject";
import Notes from "./pages/Notes";
import Tests from "./pages/Tests";
import Test from "./pages/Test";
import Analytics from "./pages/Analytics";
import Admin from "./pages/Admin";

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p style={{ padding: 24 }}>Loading...</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Protected><SubjectsProvider><Layout /></SubjectsProvider></Protected>}>
            <Route path="/" element={<Home />} />
            <Route path="/library" element={<Library />} />
            <Route path="/subjects/:id" element={<Subject />} />
            <Route path="/videos/:id" element={<Notes />} />
            <Route path="/videos/:id/test" element={<Test />} />
            <Route path="/tests" element={<Tests />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/admin" element={<Admin />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}