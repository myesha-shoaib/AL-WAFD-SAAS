import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  login as loginRequest,
  verifyClientOTP,
  logout as logoutRequest,
  getCurrentUser,
  getCurrentUserProfile,
  getCurrentUserRoles,
} from "../services/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [fullName, setFullName] = useState("");
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const canVerifyDocuments =
    !rolesLoading &&
    (user === "Administrator" ||
      roles.includes("System Manager") ||
      roles.includes("Travel Manager"));

  useEffect(() => {
    let active = true;
    let usernameLoaded = false;

    getCurrentUser()
      .then((username) => {
        if (active && username !== "Guest") {
          usernameLoaded = true;
          setUser(username);
          getCurrentUserRoles()
            .then((data) => {
              if (active) setRoles(data?.roles || []);
            })
            .catch(() => {
              if (active) setRoles([]);
            })
            .finally(() => {
              if (active) setRolesLoading(false);
            });
          getCurrentUserProfile()
            .then((profile) => {
              if (active) setFullName(profile?.full_name || "");
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          if (!usernameLoaded) setRolesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function login(username, password) {
    await loginRequest(username, password);
    await loadAuthenticatedSession();
  }

  async function loginWithOTP(mobileNumber, otp) {
    await verifyClientOTP(mobileNumber, otp);
    await loadAuthenticatedSession();
  }

  async function loadAuthenticatedSession() {
    const currentUser = await getCurrentUser();

    if (!currentUser || currentUser === "Guest") {
      throw new Error("Unable to verify login session.");
    }

    setUser(currentUser);
    setFullName("");
    setRoles([]);
    setRolesLoading(true);

    try {
      const roleData = await getCurrentUserRoles();
      setRoles(roleData?.roles || []);
    } catch {
      setRoles([]);
    } finally {
      setRolesLoading(false);
    }
    getCurrentUserProfile()
      .then((profile) => setFullName(profile?.full_name || ""))
      .catch(() => {});
  }

  async function logout() {
    await logoutRequest();
    setUser(null);
    setFullName("");
    setRoles([]);
    setRolesLoading(false);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        fullName,
        roles,
        rolesLoading,
        canVerifyDocuments,
        loading,
        login,
        loginWithOTP,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
