import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountApiError } from "./accountClient";
import { createAccount, deleteAccount, logIn, logOut, recoverPassword, type AccountUi } from "./accountCommands";
import { LocalSessionNotForgottenError } from "./accountSession";
import { pendingLocalDeletion } from "./localAccountData";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";

let answers: (string | undefined)[];
let ui: AccountUi & {
  input: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
  errorWithAction: ReturnType<typeof vi.fn>;
  info: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
};
let deleteLocalData: ReturnType<typeof vi.fn>;
let session: {
  register: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  deleteAccount: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  answers = [];
  ui = {
    input: vi.fn(async () => answers.shift()),
    confirm: vi.fn(async () => true),
    errorWithAction: vi.fn(async () => false),
    info: vi.fn(),
    error: vi.fn(),
  };
  deleteLocalData = vi.fn(async () => undefined);
  session = {
    register: vi.fn(async () => ({})),
    login: vi.fn(async () => undefined),
    logout: vi.fn(async () => undefined),
    deleteAccount: vi.fn(async () => true),
  };
});

describe("AURA: Iniciar sesión (CP-10)", () => {
  it("pide el correo y la contraseña oculta, inicia sesión y lo confirma", async () => {
    answers = ["ada@example.com", PASSWORD];

    await logIn(session, ui);

    expect(ui.input).toHaveBeenNthCalledWith(1, expect.objectContaining({ prompt: "Correo electrónico" }));
    expect(ui.input).toHaveBeenNthCalledWith(2, expect.objectContaining({ prompt: "Contraseña", password: true }));
    expect(session.login).toHaveBeenCalledWith("ada@example.com", PASSWORD);
    expect(ui.info).toHaveBeenCalledWith("Has iniciado sesión.");
  });

  it("muestra el mensaje del backend si las credenciales no son correctas", async () => {
    answers = ["ada@example.com", "otra-contraseña-inventada"];
    session.login.mockRejectedValueOnce(new AccountApiError(401, "Correo o contraseña incorrectos."));

    await logIn(session, ui);

    expect(ui.error).toHaveBeenCalledWith("Correo o contraseña incorrectos.");
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("si el usuario cancela, no hace nada", async () => {
    answers = ["ada@example.com", undefined];

    await logIn(session, ui);

    expect(session.login).not.toHaveBeenCalled();
    expect(ui.info).not.toHaveBeenCalled();
    expect(ui.error).not.toHaveBeenCalled();
  });
});

describe("AURA: Crear cuenta (CP-10)", () => {
  it("pide nombre, apellidos, correo y contraseña oculta, y crea la cuenta", async () => {
    answers = ["Ada", "Lovelace", "ada@example.com", PASSWORD];

    await createAccount(session, ui);

    expect(ui.input).toHaveBeenLastCalledWith(expect.objectContaining({ prompt: "Contraseña (mínimo 12 caracteres)", password: true }));
    expect(session.register).toHaveBeenCalledWith({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      password: PASSWORD,
    });
    expect(ui.info).toHaveBeenCalledWith("Cuenta creada. Ya puedes iniciar sesión.");
  });

  it.each([
    [409, "Ya existe una cuenta con ese correo."],
    [400, "Los datos de registro no son válidos."],
  ])("muestra el mensaje del backend ante un %i", async (status, message) => {
    answers = ["Ada", "Lovelace", "ada@example.com", PASSWORD];
    session.register.mockRejectedValueOnce(new AccountApiError(status, message));

    await createAccount(session, ui);

    expect(ui.error).toHaveBeenCalledWith(message);
  });
});

describe("AURA: Cerrar sesión (CP-10)", () => {
  it("cierra la sesión y lo confirma", async () => {
    await logOut(session, ui);

    expect(session.logout).toHaveBeenCalled();
    expect(ui.info).toHaveBeenCalledWith("Has cerrado sesión.");
  });
});

describe("errores inesperados", () => {
  it("muestran un mensaje genérico sin el detalle del error", async () => {
    answers = ["ada@example.com", PASSWORD];
    session.login.mockRejectedValueOnce(new Error(`detalle interno con ${PASSWORD}`));

    await logIn(session, ui);

    expect(ui.error).toHaveBeenCalledWith("No se pudo completar la operación.");
  });
});

describe("AURA: Cerrar sesión sin sesión abierta (revisión de la #100)", () => {
  it("avisa de que no hay ninguna sesión abierta", async () => {
    session.logout.mockResolvedValueOnce(false);

    await logOut(session, ui);

    expect(ui.info).toHaveBeenCalledWith("No hay ninguna sesión abierta.");
    expect(ui.info).not.toHaveBeenCalledWith("Has cerrado sesión.");
  });
});

describe("AURA: Recuperar contraseña (HU13-T02)", () => {
  const CODE = "codigo-inventado-de-prueba-000000000000000000";
  const NEW_PASSWORD = "otra-contraseña-inventada";
  let recovery: { requestPasswordReset: ReturnType<typeof vi.fn>; resetPassword: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    recovery = { requestPasswordReset: vi.fn(async () => undefined), resetPassword: vi.fn(async () => undefined) };
  });

  it("pide el correo, solicita el código y fija la contraseña nueva con campos ocultos (E-02)", async () => {
    answers = ["ada@example.com", CODE, NEW_PASSWORD, NEW_PASSWORD];

    await recoverPassword(recovery, ui);

    expect(ui.input).toHaveBeenNthCalledWith(1, expect.objectContaining({ prompt: "Correo electrónico" }));
    expect(recovery.requestPasswordReset).toHaveBeenCalledWith("ada@example.com");
    expect(ui.input).toHaveBeenNthCalledWith(2, expect.objectContaining({ prompt: "Código recibido por correo", password: true }));
    expect(ui.input).toHaveBeenNthCalledWith(3, expect.objectContaining({ prompt: "Contraseña nueva (entre 12 y 256 caracteres)", password: true }));
    expect(ui.input).toHaveBeenNthCalledWith(4, expect.objectContaining({ prompt: "Repite la contraseña nueva", password: true }));
    expect(recovery.resetPassword).toHaveBeenCalledWith(CODE, NEW_PASSWORD);
    expect(ui.info).toHaveBeenLastCalledWith("Contraseña cambiada. Inicia sesión con la contraseña nueva.");
    expect(ui.error).not.toHaveBeenCalled();
  });

  it.each([
    ["el correo", [undefined], false],
    ["el código", ["ada@example.com", undefined], true],
    ["la contraseña nueva", ["ada@example.com", CODE, undefined], true],
    ["la repetición", ["ada@example.com", CODE, NEW_PASSWORD, undefined], true],
  ])("si el usuario cancela %s, no envía nada más (E-03)", async (_step, steps, requested) => {
    answers = steps as (string | undefined)[];

    await recoverPassword(recovery, ui);

    expect(recovery.requestPasswordReset).toHaveBeenCalledTimes(requested ? 1 : 0);
    expect(recovery.resetPassword).not.toHaveBeenCalled();
  });

  it("si la repetición no coincide, avisa y no envía la confirmación (E-04)", async () => {
    answers = ["ada@example.com", CODE, NEW_PASSWORD, "otra-distinta-inventada"];

    await recoverPassword(recovery, ui);

    expect(ui.error).toHaveBeenCalledWith("Las contraseñas no coinciden.");
    expect(recovery.resetPassword).not.toHaveBeenCalled();
  });

  it("si la solicitud falla, muestra el error y no pide el código (E-05)", async () => {
    answers = ["ada@example.com", CODE, NEW_PASSWORD, NEW_PASSWORD];
    recovery.requestPasswordReset.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."));

    await recoverPassword(recovery, ui);

    expect(ui.error).toHaveBeenCalledWith("No se pudo conectar con el servidor de cuentas.");
    expect(ui.input).toHaveBeenCalledTimes(1);
  });

  it("muestra el mensaje fijo del backend y ningún mensaje incluye el código ni las contraseñas (E-05)", async () => {
    answers = ["ada@example.com", CODE, NEW_PASSWORD, NEW_PASSWORD];
    recovery.resetPassword.mockRejectedValueOnce(new AccountApiError(400, "El código no es válido o ha caducado."));

    await recoverPassword(recovery, ui);

    expect(ui.error).toHaveBeenCalledWith("El código no es válido o ha caducado.");
    const shown = JSON.stringify([...ui.info.mock.calls, ...ui.error.mock.calls, ...ui.input.mock.calls]);
    for (const value of [CODE, NEW_PASSWORD]) expect(shown).not.toContain(value);
  });
});

describe("AURA: Eliminar cuenta (HU06-T01, T02)", () => {
  beforeEach(() => {
    answers = [PASSWORD];
  });

  it("pide confirmación antes de solicitar la baja", async () => {
    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.confirm).toHaveBeenCalledWith(expect.stringContaining("no se puede deshacer"), "Eliminar cuenta");
    expect(ui.confirm.mock.invocationCallOrder[0]).toBeLessThan(session.deleteAccount.mock.invocationCallOrder[0]!);
  });

  it("si el usuario cancela la confirmación, no hace nada", async () => {
    ui.confirm.mockResolvedValueOnce(false);

    await deleteAccount(session, ui, deleteLocalData);

    expect(session.deleteAccount).not.toHaveBeenCalled();
    expect(ui.info).not.toHaveBeenCalled();
    expect(ui.error).not.toHaveBeenCalled();
  });

  it("comunica que la cuenta se ha eliminado", async () => {
    await deleteAccount(session, ui, deleteLocalData);

    expect(session.deleteAccount).toHaveBeenCalledWith(PASSWORD);
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  });

  it("sin sesión abierta, pide iniciar sesión", async () => {
    session.deleteAccount.mockResolvedValueOnce(false);

    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.info).toHaveBeenCalledWith("No hay ninguna sesión abierta. Inicia sesión para eliminar tu cuenta.");
  });

  it("si la baja falla, muestra el mensaje del backend y no la da por hecha", async () => {
    session.deleteAccount.mockRejectedValueOnce(new AccountApiError(401, "La sesión no es válida."));

    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.error).toHaveBeenCalledWith("La sesión no es válida.");
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("tras confirmar, pide la contraseña actual oculta (HU06-T02)", async () => {
    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.input).toHaveBeenCalledWith(expect.objectContaining({ prompt: "Contraseña actual", password: true }));
    expect(ui.confirm.mock.invocationCallOrder[0]).toBeLessThan(ui.input.mock.invocationCallOrder[0]!);
  });

  it("si el usuario cancela la contraseña, no hace nada (HU06-T02)", async () => {
    answers = [undefined];

    await deleteAccount(session, ui, deleteLocalData);

    expect(session.deleteAccount).not.toHaveBeenCalled();
    expect(ui.info).not.toHaveBeenCalled();
    expect(ui.error).not.toHaveBeenCalled();
  });

  it("si la contraseña no es correcta, lo indica y no da la baja por hecha (HU06-T02)", async () => {
    session.deleteAccount.mockRejectedValueOnce(new AccountApiError(403, "La contraseña actual no es correcta."));

    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.error).toHaveBeenCalledWith("La contraseña actual no es correcta.");
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("si el backend no responde, avisa de que la sesión local se ha cerrado sin confirmar la baja (HU06-T04)", async () => {
    session.deleteAccount.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."));

    await deleteAccount(session, ui, deleteLocalData);

    expect(ui.error).toHaveBeenCalledWith(
      "No se pudo conectar con el servidor de cuentas. Se ha cerrado la sesión en este equipo, pero puede que la cuenta no se haya eliminado: inicia sesión y vuelve a intentarlo.",
    );
    expect(ui.info).not.toHaveBeenCalled();
  });

  describe("datos guardados en el equipo (HU06-T05)", () => {
    const FAILED = "No se pudieron borrar los datos guardados en este equipo.";

    it("tras la baja en el backend, borra los datos locales antes de darla por terminada", async () => {
      await deleteAccount(session, ui, deleteLocalData);

      expect(deleteLocalData).toHaveBeenCalledOnce();
      expect(session.deleteAccount.mock.invocationCallOrder[0]).toBeLessThan(deleteLocalData.mock.invocationCallOrder[0]!);
      expect(deleteLocalData.mock.invocationCallOrder[0]).toBeLessThan(ui.info.mock.invocationCallOrder[0]!);
      expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
    });

    it.each([
      ["el backend rechaza la baja", () => session.deleteAccount.mockRejectedValueOnce(new AccountApiError(403, "La contraseña actual no es correcta."))],
      ["el backend no responde", () => session.deleteAccount.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."))],
      ["no hay sesión abierta", () => session.deleteAccount.mockResolvedValueOnce(false)],
    ])("no borra los datos locales si %s", async (_case, arrange) => {
      arrange();

      await deleteAccount(session, ui, deleteLocalData);

      expect(deleteLocalData).not.toHaveBeenCalled();
    });

    it("si el borrado local falla, lo indica con la opción de reintentar y no da la baja por terminada", async () => {
      deleteLocalData.mockRejectedValueOnce(new Error(FAILED));

      await deleteAccount(session, ui, deleteLocalData);

      expect(ui.errorWithAction).toHaveBeenCalledWith(
        `La cuenta se ha eliminado del servidor, pero ${FAILED.charAt(0).toLowerCase()}${FAILED.slice(1)}`,
        "Reintentar",
      );
      expect(ui.info).not.toHaveBeenCalled();
    });

    it("al reintentar, vuelve a borrar los datos locales y, si lo consigue, da la baja por terminada", async () => {
      deleteLocalData.mockRejectedValueOnce(new Error(FAILED));
      ui.errorWithAction.mockResolvedValueOnce(true);

      await deleteAccount(session, ui, deleteLocalData);

      expect(deleteLocalData).toHaveBeenCalledTimes(2);
      expect(session.deleteAccount).toHaveBeenCalledOnce();
      expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
    });
  });
});

describe("AURA: Eliminar cuenta, retomar el borrado local (HU06-T05, revisión de la #204)", () => {
  const RESUME = "Los datos siguen guardados en este equipo. Ejecuta «AURA: Eliminar cuenta» para terminar de borrarlos.";
  let pending: { isPending: ReturnType<typeof vi.fn>; mark: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    pending = { isPending: vi.fn(async () => false), mark: vi.fn(async () => undefined), clear: vi.fn(async () => undefined) };
    answers = [PASSWORD];
  });

  it("deja el borrado pendiente tras la baja en el backend y lo quita al terminarlo", async () => {
    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(session.deleteAccount.mock.invocationCallOrder[0]).toBeLessThan(pending.mark.mock.invocationCallOrder[0]!);
    expect(pending.mark.mock.invocationCallOrder[0]).toBeLessThan(deleteLocalData.mock.invocationCallOrder[0]!);
    expect(deleteLocalData.mock.invocationCallOrder[0]).toBeLessThan(pending.clear.mock.invocationCallOrder[0]!);
  });

  it("si se deja de reintentar, conserva el borrado pendiente y explica cómo retomarlo", async () => {
    deleteLocalData.mockRejectedValueOnce(new Error("No se pudieron borrar los datos guardados en este equipo."));

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(pending.mark).toHaveBeenCalledOnce();
    expect(pending.clear).not.toHaveBeenCalled();
    expect(ui.error).toHaveBeenCalledWith(RESUME);
  });

  it("con un borrado pendiente, lo retoma sin pedir confirmación ni contraseña y sin llamar al backend", async () => {
    pending.isPending.mockResolvedValue(true);

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(ui.confirm).not.toHaveBeenCalled();
    expect(ui.input).not.toHaveBeenCalled();
    expect(session.deleteAccount).not.toHaveBeenCalled();
    expect(deleteLocalData).toHaveBeenCalledOnce();
    expect(pending.clear).toHaveBeenCalledOnce();
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  });

  it.each([
    ["el backend rechaza la baja", () => session.deleteAccount.mockRejectedValueOnce(new AccountApiError(403, "La contraseña actual no es correcta."))],
    ["no hay sesión abierta", () => session.deleteAccount.mockResolvedValueOnce(false)],
  ])("no deja ningún borrado pendiente si %s", async (_case, arrange) => {
    arrange();

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(pending.mark).not.toHaveBeenCalled();
  });
});

describe("AURA: Eliminar cuenta, fallos del llavero tras la baja (HU06-T05, revisión de la #204)", () => {
  const NOT_RESUMABLE =
    "Los datos siguen guardados en este equipo y no se pudo guardar el borrado pendiente para retomarlo más tarde.";
  let pending: { isPending: ReturnType<typeof vi.fn>; mark: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    pending = { isPending: vi.fn(async () => false), mark: vi.fn(async () => undefined), clear: vi.fn(async () => undefined) };
    answers = [PASSWORD];
  });

  it("si el backend confirma la baja pero no se borra la sesión, la da por hecha y hace la limpieza local", async () => {
    session.deleteAccount.mockRejectedValueOnce(new LocalSessionNotForgottenError());

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(pending.mark).toHaveBeenCalledOnce();
    expect(deleteLocalData).toHaveBeenCalledOnce();
    expect(ui.error).not.toHaveBeenCalled();
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  });

  it("si no se puede guardar el borrado pendiente, hace igualmente la limpieza local", async () => {
    pending.mark.mockRejectedValueOnce(new Error("fallo simulado del llavero"));

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(deleteLocalData).toHaveBeenCalledOnce();
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  });

  it("si tampoco se borran los datos y se deja de reintentar, no promete que se pueda retomar", async () => {
    pending.mark.mockRejectedValue(new Error("fallo simulado del llavero"));
    deleteLocalData.mockRejectedValue(new Error("No se pudieron borrar los datos guardados en este equipo."));

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(ui.errorWithAction).toHaveBeenCalledWith(expect.stringContaining("La cuenta se ha eliminado del servidor"), "Reintentar");
    expect(ui.error).toHaveBeenCalledWith(NOT_RESUMABLE);
    expect(ui.error).not.toHaveBeenCalledWith(expect.stringContaining("Ejecuta «AURA: Eliminar cuenta»"));
  });
});

describe("AURA: Eliminar cuenta, retomar tras cerrar el aviso con el llavero caído (HU06-T05, revisión de la #204)", () => {
  it("la segunda ejecución retoma solo el borrado local, sin repetir la baja en el servidor", async () => {
    const values = new Map<string, unknown>();
    const pending = pendingLocalDeletion({
      get: (key: string) => values.get(key),
      update: async (key: string, value: unknown) => {
        if (value === undefined) values.delete(key);
        else values.set(key, value);
      },
    });
    // El llavero falla: no se borra la sesión al confirmar la baja ni en la limpieza, y el usuario cierra el aviso.
    session.deleteAccount.mockRejectedValueOnce(new LocalSessionNotForgottenError());
    deleteLocalData.mockRejectedValueOnce(new Error("No se pudieron borrar los datos guardados en este equipo."));
    answers = [PASSWORD];

    await deleteAccount(session, ui, deleteLocalData, pending);
    expect(ui.error).toHaveBeenCalledWith(
      "Los datos siguen guardados en este equipo. Ejecuta «AURA: Eliminar cuenta» para terminar de borrarlos.",
    );

    await deleteAccount(session, ui, deleteLocalData, pending);

    expect(session.deleteAccount).toHaveBeenCalledOnce();
    expect(ui.confirm).toHaveBeenCalledOnce();
    expect(deleteLocalData).toHaveBeenCalledTimes(2);
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
    expect(await pending.isPending()).toBe(false);
  });
});
