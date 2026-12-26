console.log("🔥 APP.JS CARGADO");

// ============================================
// CALENDARIO DEL GREMIO
// ============================================


// ============================================
// SUPABASE
// ============================================

const SUPABASE_URL = "https://nmmetzityubqbrbpibee.supabase.co";
const SUPABASE_KEY = "sb_publishable_o8bXQ5puE8EUgEn_c_qM6A_7OOxZIsX"; 

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,      // Mantiene la sesión guardada en el navegador
            autoRefreshToken: true,    // Renueva el token automáticamente
            detectSessionInUrl: true   // Captura el token cuando regresas de Discord OAuth
        }
    }
);

// ============================================
// COMPROBAR SESIÓN AL CARGAR LA PÁGINA (PON ESTO AQUÍ)
// ============================================

const btnConectarDiscord = document.getElementById("discordButton"); // Asegúrate de que este sea el ID de tu botón

function updateDiscordButtonState(session) {
    const user = session?.user || currentUser;
    const hasDiscordIdentity = !!user?.identities?.some(identity => identity.provider === "discord");
    const connected = hasDiscordIdentity || !!currentProfile?.discord_id;
    if (btnConectarDiscord) {
        btnConectarDiscord.style.display = "inline-flex";
        btnConectarDiscord.disabled = connected;
        btnConectarDiscord.textContent = connected ? "✓ Discord conectado" : "🎮 Conectar Discord";
        btnConectarDiscord.classList.toggle("discord-connected", connected);
        btnConectarDiscord.title = connected ? "Tu cuenta de Discord ya está vinculada." : "Vincular tu cuenta de Discord.";
        btnConectarDiscord.setAttribute("aria-label", btnConectarDiscord.title);
    }
}

supabaseClient.auth.getSession().then(({ data: { session } }) => {
    updateDiscordButtonState(session);
});

supabaseClient.auth.onAuthStateChange((event, session) => {
    updateDiscordButtonState(session);
});


// ============================================
// ELEMENTOS DEL DOM
// ============================================

const calendar = document.getElementById("calendar");
const monthTitle = document.getElementById("monthTitle");
const previousMonthButton = document.getElementById("previousMonth");
const nextMonthButton = document.getElementById("nextMonth");
const todayButton = document.getElementById("todayButton");
const timezoneName = document.getElementById("timezoneName");
const eventsList = document.getElementById("eventsList");
const addEventButton = document.getElementById("addEventButton");
const eventModal = document.getElementById("eventModal");
const closeModal = document.getElementById("closeModal");
const eventForm = document.getElementById("eventForm");
const createEventButton = document.getElementById("createEventButton");

if (createEventButton) {
    createEventButton.addEventListener("click", () => {
        console.log("🔥 BOTÓN CREAR ACTIVIDAD PRESIONADO");
        eventForm.dispatchEvent(
            new Event("submit", {
                bubbles: true,
                cancelable: true
            })
        );
    });
}
console.log("🧪 eventForm encontrado:", eventForm);

const submitButtonTest = document.querySelector(
    "#eventForm .submit-button"
);

console.log("🧪 BOTÓN ENCONTRADO:", submitButtonTest);

if (submitButtonTest) {
    submitButtonTest.addEventListener("click", () => {
        console.log("🔥🔥 CLICK DIRECTO EN CREAR ACTIVIDAD");
    });
}

const notificationButton = document.getElementById("notificationButton");
if (notificationButton) {
    notificationButton.addEventListener("click", enableNotifications);
}
const changeNameButton = document.getElementById("changeNameButton");


// ============================================
// VARIABLES GLOBALES
// ============================================

let currentDate = new Date();
let events = [];
let participants = [];
let participantsByEvent = new Map();
let joinedEventIds = new Set();
let currentUser = null;
let currentProfile = null;
let editingEventId = null;
let creatorSelectedCharacterIds = null;

// ============================================
// FILTROS GLOBALES
// ============================================

let currentViewFilter = "upcoming"; // 'upcoming', 'my_events', 'past'
let currentCategoryFilter = "all";  // 'all', 'raid', 'dungeon', 'quest', etc.

// ============================================
// CONTROL DE PESTAÑAS Y FILTROS
// ============================================

document.querySelectorAll(".filter-tab").forEach(tab => {

    tab.addEventListener("click", () => {

        // Cambiar vista
        currentViewFilter = tab.dataset.view;

        // Cambiar apariencia de pestaña activa
        document.querySelectorAll(".filter-tab").forEach(t => {
            t.classList.remove("active");
        });

        tab.classList.add("active");

        // Actualizar lista
        renderEvents();
    });

});


// ============================================
// FILTRO POR TIPO DE ACTIVIDAD
// ============================================

const categoryFilterSelect =
    document.getElementById("categoryFilterSelect");

if (categoryFilterSelect) {

    categoryFilterSelect.addEventListener("change", () => {

        currentCategoryFilter =
            categoryFilterSelect.value;

        renderEvents();

    });

}

// ============================================
// COMPROBAR SI UN EVENTO YA PASÓ
// ============================================

function isPastEvent(
    eventDate,
    eventTime,
    timezone = "America/Bogota"
) {

    if (!eventDate) return false;

    const eventDateTime =
        eventDateTimeToDate(
            eventDate,
            eventTime || "23:59",
            timezone
        );

    if (!eventDateTime) return false;

    return eventDateTime.getTime() <
        Date.now();
}


// ============================================
// ZONA HORARIA
// ============================================

function getTimezone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function showTimezone() {
    if (timezoneName) {
        timezoneName.textContent = getTimezone();
    }
}


// ============================================
// USUARIO / SESIÓN
// ============================================

async function loginAnonymous() {
    const { data: sessionData } = await supabaseClient.auth.getSession();

    if (sessionData && sessionData.session && sessionData.session.user) {
        currentUser = sessionData.session.user;
        console.log("Sesión existente:", currentUser.id);
        return true;
    }

    const { data, error } = await supabaseClient.auth.signInAnonymously();

    if (error) {
        console.error("Error iniciando sesión:", error);
        alert("No se pudo conectar con Supabase.");
        return false;
    }

    currentUser = data.user;
    console.log("Nuevo usuario:", currentUser.id);
    return true;
}


// ============================================
// CARGAR PERFIL
// ============================================

async function loadProfile() {
    if (!currentUser) return;

    const {
        data,
        error
    } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();

    if (error) {
        console.error(
            "Error cargando perfil:",
            error
        );
        return;
    }

    // ========================================
    // PERFIL NO EXISTE
    // ========================================

    if (!data) {
        const { data: authData } = await supabaseClient.auth.getUser();
        const authUser = authData?.user || currentUser;
        const discordIdentity = authUser?.identities?.find(
            identity => identity.provider === "discord"
        );

        if (discordIdentity) {
            const discordId =
                discordIdentity.identity_data?.provider_id ||
                discordIdentity.identity_data?.sub ||
                discordIdentity.id;
            const discordName =
                authUser.user_metadata?.full_name ||
                authUser.user_metadata?.name ||
                authUser.user_metadata?.username ||
                "Jugador";

            const { data: createdProfile, error: createProfileError } =
                await supabaseClient
                    .from("profiles")
                    .upsert({
                        id: authUser.id,
                        player_name: discordName,
                        discord_id: discordId,
                        discord_username: discordName
                    }, { onConflict: "id" })
                    .select()
                    .single();

            if (createProfileError) {
                console.error("Error creando perfil de Discord:", createProfileError);
                alert("Discord se conectó, pero no se pudo crear tu perfil.");
                return;
            }

            currentUser = authUser;
            currentProfile = createdProfile;
            updateProfileDisplay();
            updateDiscordButtonState({user:authUser});
            return;
        }

        showFirstLoginModal();
        return;
    }

    // ========================================
    // PERFIL EXISTE
    // ========================================

    currentProfile = data;
    updateProfileDisplay();
    updateDiscordButtonState({user:currentUser});
}

// ============================================
// PRIMER ACCESO (NUEVO)
// ============================================

function showFirstLoginModal() {
    return new Promise((resolve) => {
        const modal = document.createElement("div");

        modal.style.position = "fixed";
        modal.style.top = "0";
        modal.style.left = "0";
        modal.style.width = "100%";
        modal.style.height = "100%";
        modal.style.background = "rgba(0,0,0,0.75)";
        modal.style.display = "flex";
        modal.style.alignItems = "center";
        modal.style.justifyContent = "center";
        modal.style.zIndex = "99999";

        modal.innerHTML = `
            <div style="
                background:#242424;
                color:white;
                width:90%;
                max-width:420px;
                padding:25px;
                border-radius:12px;
                box-sizing:border-box;
                text-align:center;
                box-shadow:0 10px 40px rgba(0,0,0,.5);
            ">
                <h2 style="
                    margin-top:0;
                    margin-bottom:10px;
                ">
                    👋 Bienvenido
                </h2>

                <p style="
                    color:#ccc;
                    margin-bottom:20px;
                ">
                    ¿Cómo quieres identificarte en el calendario?
                </p>

                <input
                    id="firstLoginName"
                    type="text"
                    placeholder="Tu nombre en el gremio"
                    maxlength="30"
                    style="
                        width:100%;
                        box-sizing:border-box;
                        padding:12px;
                        border-radius:6px;
                        border:1px solid #555;
                        background:#181818;
                        color:white;
                        margin-bottom:10px;
                        font-size:14px;
                    "
                >

                <button
                    id="firstLoginContinue"
                    style="
                        width:100%;
                        padding:12px;
                        border:0;
                        border-radius:6px;
                        background:#5865F2;
                        color:white;
                        font-size:14px;
                        cursor:pointer;
                        font-weight:bold;
                    "
                >
                    Continuar
                </button>

                <div style="
                    margin:18px 0;
                    color:#777;
                ">
                    ─────────── O ───────────
                </div>

                <button
                    id="firstLoginDiscord"
                    style="
                        width:100%;
                        padding:12px;
                        border:0;
                        border-radius:6px;
                        background:#5865F2;
                        color:white;
                        font-size:14px;
                        cursor:pointer;
                        font-weight:bold;
                    "
                >
                    🎮 Continuar con Discord
                </button>
            </div>
        `;

        document.body.appendChild(modal);

        const nameInput = modal.querySelector("#firstLoginName");
        const continueButton = modal.querySelector("#firstLoginContinue");
        const discordButton = modal.querySelector("#firstLoginDiscord");

        // ====================================
        // CONTINUAR CON NOMBRE
        // ====================================

        continueButton.addEventListener(
            "click",
            async () => {
                const playerName = nameInput.value.trim();

                if (!playerName) {
                    alert("Necesitas poner un nombre.");
                    return;
                }

                continueButton.disabled = true;

                const {
                    data: newProfile,
                    error: createError
                } = await supabaseClient
                    .from("profiles")
                    .insert({
                        id: currentUser.id,
                        player_name: playerName
                    })
                    .select()
                    .single();

                if (createError) {
                    console.error("Error creando perfil:", createError);
                    alert("No se pudo crear tu perfil.");
                    continueButton.disabled = false;
                    return;
                }

                currentProfile = newProfile;
                modal.remove();
                updateProfileDisplay();
                resolve();
            }
        );

        // ====================================
        // CONTINUAR CON DISCORD
        // ====================================

        discordButton.addEventListener(
            "click",
            () => {
                sessionStorage.setItem(
                    "discord_first_login",
                    "true"
                );
                connectDiscord();
            }
        );

        // ====================================
        // ENTER EN EL CAMPO
        // ====================================

        nameInput.addEventListener(
            "keydown",
            event => {
                if (event.key === "Enter") {
                    continueButton.click();
                }
            }
        );

        nameInput.focus();
    });
}


// ============================================
// MOSTRAR NOMBRE DEL JUGADOR
// ============================================

function updateProfileDisplay() {
    const display = document.getElementById("playerNameDisplay");
    if (!display || !currentProfile) return;

    display.textContent = `👤 ${currentProfile.player_name}`;
}


// ============================================
// CAMBIAR NOMBRE
// ============================================

async function changePlayerName() {
    if (!currentUser || !currentProfile) return;

    const newName = prompt("Nuevo nombre del jugador:", currentProfile.player_name);
    if (!newName || !newName.trim()) return;

    const cleanName = newName.trim();

    const { data, error } = await supabaseClient
        .from("profiles")
        .update({
            player_name: cleanName,
            updated_at: new Date().toISOString()
        })
        .eq("id", currentUser.id)
        .select()
        .single();

    if (error) {
        console.error("Error cambiando nombre:", error);
        alert("No se pudo cambiar el nombre.");
        return;
    }

    currentProfile = data;
    updateProfileDisplay();
}


// ============================================
// NOTIFICACIONES PUSH & VAPID
// ============================================

const VAPID_PUBLIC_KEY = "BOK3lrJGlltGR-5pN81n13l4t9u0cvvrphSXQ6VyjExqv2cEOtuymqqJcwSaHsiw0-4s4I3miJGA16EeoXX6bm0";

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function updateNotificationButton() {
    if (!notificationButton) return;

    if (!("Notification" in window)) {
        notificationButton.textContent = "❌ No compatible";
        notificationButton.disabled = true;
        return;
    }

    if (Notification.permission === "granted") {
        notificationButton.textContent = "🔔 Notificaciones activadas";
        return;
    }

    if (Notification.permission === "denied") {
        notificationButton.textContent = "🚫 Notificaciones bloqueadas";
        return;
    }

    notificationButton.textContent = "🔔 Activar notificaciones";
}


// ============================================
// GUARDAR SUSCRIPCIÓN EN SUPABASE
// ============================================

async function subscribeToPush(silent = false) {

    console.log("🔔 INICIANDO SUSCRIPCIÓN PUSH");

    if (!("serviceWorker" in navigator)) {
        alert("❌ Este navegador no soporta Service Worker.");
        return false;
    }

    if (!currentUser) {
        alert("❌ No hay usuario conectado.");
        return false;
    }

    try {

        console.log("👤 Usuario:", currentUser.id);

        const registration =
            await navigator.serviceWorker.ready;

        console.log(
            "✅ Service Worker listo:",
            registration
        );

        let subscription =
            await registration.pushManager.getSubscription();

        console.log(
            "📱 Suscripción actual:",
            subscription
        );

        // Crear una nueva si no existe
        if (!subscription) {

            console.log("🆕 Creando nueva suscripción...");

            const convertedKey =
                urlBase64ToUint8Array(
                    VAPID_PUBLIC_KEY
                );

            subscription =
                await registration.pushManager.subscribe({

                    userVisibleOnly: true,

                    applicationServerKey:
                        convertedKey

                });

            console.log(
                "✅ Nueva suscripción creada:",
                subscription
            );
        }

        const jsonSub =
            subscription.toJSON();

        if (
            !jsonSub.endpoint ||
            !jsonSub.keys?.p256dh ||
            !jsonSub.keys?.auth
        ) {

            console.error(
                "❌ Suscripción incompleta:",
                jsonSub
            );

            if (!silent) alert("❌ El navegador creó una suscripción incompleta.");

            return false;
        }

        console.log(
            "📦 Guardando suscripción:",
            jsonSub.endpoint
        );

        const { data, error } = await supabaseClient.functions.invoke("send-push", {
            body: {
                type: "register_subscription",
                subscription: {
                    endpoint: jsonSub.endpoint,
                    keys: {
                        p256dh: jsonSub.keys.p256dh,
                        auth: jsonSub.keys.auth
                    }
                }
            }
        });

        if (error || !data?.success) {
            console.error("❌ ERROR SUPABASE:", error || data);
            if (!silent) alert("❌ No se pudo guardar la suscripción:\n\n" + (error?.message || data?.error || "Error desconocido"));
            return false;
        }

        console.log("🟢 SUSCRIPCIÓN GUARDADA:", data);
        if (!silent) alert("✅ Notificaciones configuradas correctamente.");
        return true;

    } catch (err) {

        console.error(
            "❌ ERROR CREANDO SUSCRIPCIÓN:",
            err
        );

        if (!silent) alert("❌ Error configurando notificaciones:\n\n" + (err.message || err));

        return false;
    }
}

async function enableNotifications() {
    if (!("Notification" in window)) {
        alert("Tu navegador no soporta notificaciones.");
        return;
    }

    if (Notification.permission === "granted") {
        const saved = await subscribeToPush(true);
        alert(saved
            ? "✅ Las notificaciones ya están activadas y este dispositivo está vinculado a tu cuenta."
            : "⚠️ El permiso está activo, pero no se pudo registrar este dispositivo. Revisa la consola e inténtalo de nuevo.");
        return;
    }

    if (Notification.permission === "denied") {
        alert("🚫 Las notificaciones están bloqueadas en tu navegador.\n\nPara activarlas, debes hacer clic en el candado 🔒 al lado de la URL y permitir los permisos de Notificaciones.");
        updateNotificationButton();
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
        updateNotificationButton();
        const saved = await subscribeToPush(true);
        alert(saved
            ? "🔔 ¡Perfecto! Las notificaciones se han activado con éxito."
            : "⚠️ El permiso está concedido, pero no se pudo registrar este dispositivo.");
    } else {
        updateNotificationButton();
        alert("⚠️ No se pudieron activar las notificaciones porque se rechazó el permiso.");
    }
}


// ============================================
// CARGAR EVENTOS
// ============================================

async function loadEvents() {
    console.time("⏱️ loadEvents");

    // Mostrar inmediatamente los datos guardados en el navegador.
    try {
        const cachedEvents = localStorage.getItem("events");
        const cachedParticipants = localStorage.getItem("event_participants");

        if (cachedEvents) {
            const parsedEvents = JSON.parse(cachedEvents);
            if (Array.isArray(parsedEvents)) events = parsedEvents;
        }

        if (cachedParticipants) {
            const parsedParticipants = JSON.parse(cachedParticipants);
            if (Array.isArray(parsedParticipants)) {
                participants = parsedParticipants;
                rebuildParticipantIndex();
            }
        }

        if (cachedEvents || cachedParticipants) {
            renderCalendar();
            renderEvents();
        }
    } catch (error) {
        console.warn("No se pudo utilizar la caché local:", error);
    }

    // Descargar participantes en segundo plano mientras llegan los eventos.
    const participantsPromise = loadParticipants();

    const { data, error } = await supabaseClient
        .from("events")
        .select("*")
        .order("event_date", { ascending: true })
        .order("event_time", { ascending: true });

    if (error) {
        console.error("Error cargando eventos:", error);
        await participantsPromise;
        renderEvents();
        console.timeEnd("⏱️ loadEvents");
        return;
    }

    events = data || [];

    // El calendario y las tarjetas aparecen sin esperar los nombres ni los participantes.
    renderCalendar();
    renderEvents();

    // Cargar los nombres de los creadores en paralelo con los participantes.
    const creatorIds = [...new Set(events.map(event => event.user_id).filter(Boolean))];

    const profilesPromise = creatorIds.length
        ? supabaseClient
            .from("profiles")
            .select("id, player_name")
            .in("id", creatorIds)
        : Promise.resolve({ data: [], error: null });

    const [profilesResult] = await Promise.all([
        profilesPromise,
        participantsPromise
    ]);

    if (profilesResult.error) {
        console.error("Error cargando creadores:", profilesResult.error);
    } else {
        const profilesMap = new Map(
            (profilesResult.data || []).map(profile => [profile.id, profile.player_name])
        );

        events.forEach(event => {
            event.creator_name = profilesMap.get(event.user_id) || "Usuario";
        });
    }

    try {
        localStorage.setItem("events", JSON.stringify(events));
    } catch (cacheError) {
        console.warn("No se pudo guardar la caché de eventos:", cacheError);
    }

    // Actualizar las tarjetas con los participantes y nombres definitivos.
    renderEvents();

    console.log("💾 Caché guardado:", events.length, "eventos");
    void retryPendingDiscordPublications();
    console.timeEnd("⏱️ loadEvents");
}

// Reintentar publicaciones que fallaron después de guardar la actividad.
const discordPublicationRetries = new Set();
async function retryPendingDiscordPublications() {
    if (!currentUser) return;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const pending = events.filter(event =>
        event.user_id === currentUser.id &&
        !event.discord_message_id &&
        event.created_at &&
        new Date(event.created_at).getTime() >= cutoff
    );
    for (const event of pending) {
        const key = "discord-publication-retry-" + event.id;
        const lastAttempt = Number(sessionStorage.getItem(key) || 0);
        if (discordPublicationRetries.has(String(event.id)) || sessionStorage.getItem(key) === "done" || (lastAttempt && Date.now() - lastAttempt < 10 * 60 * 1000)) continue;
        discordPublicationRetries.add(String(event.id));
        sessionStorage.setItem(key, String(Date.now()));
        try {
            const { data, error } = await supabaseClient.functions.invoke("discord-event", {
                body: { ...event, player_name: currentProfile?.player_name || event.creator_name || null }
            });
            if (error || data?.error || !data?.success) throw error || new Error(data?.message || data?.error || "Discord no confirmó la publicación.");
            sessionStorage.setItem(key, "done");
            console.log("📢 Publicación pendiente recuperada en Discord:", event.id);
            const { data: refreshed } = await supabaseClient.from("events").select("*").eq("id", event.id).maybeSingle();
            if (refreshed) {
                events = events.map(item => String(item.id) === String(event.id) ? { ...item, ...refreshed } : item);
                localStorage.setItem("events", JSON.stringify(events));
            }
        } catch (error) {
            console.error("⚠️ No se pudo recuperar la publicación de Discord:", event.id, error);
        } finally {
            discordPublicationRetries.delete(String(event.id));
        }
    }
}


// ============================================
// ÍNDICE Y CARGA DE PARTICIPANTES
// ============================================

function rebuildParticipantIndex() {
    participantsByEvent = new Map();
    joinedEventIds = new Set();

    participants.forEach(participant => {
        if (!participantsByEvent.has(participant.event_id)) {
            participantsByEvent.set(participant.event_id, []);
        }

        participantsByEvent.get(participant.event_id).push(participant);

        if (currentUser && participant.user_id === currentUser.id) {
            joinedEventIds.add(participant.event_id);
        }
    });
}


async function loadParticipants() {
    const { data, error } = await supabaseClient
        .from("event_participants")
        .select("*,event_participant_characters(character_id,characters(id,name,class_key))");

    if (error) {
        console.error("Error cargando participantes:", error);
        return false;
    }

    participants = data || [];
    rebuildParticipantIndex();

    try {
        localStorage.setItem("event_participants", JSON.stringify(participants));
    } catch (cacheError) {
        console.warn("No se pudo guardar la caché de participantes:", cacheError);
    }

    console.log("👥 Participantes cargados:", participants.length);
    return true;
}


// ============================================
// FORMATOS Y FUNCIONES AUXILIARES
// ============================================

function formatDate(date) {

    return date.toLocaleDateString(
        "es-ES",
        {
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        }
    );

}



// ============================================
// CONVERSIÓN DE ZONA HORARIA
// ============================================

const dateTimeFormatterCache = new Map();

function getCachedDateTimeFormatter(locale, options) {
    const key = locale + "|" + JSON.stringify(options);
    let formatter = dateTimeFormatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(locale, options);
        dateTimeFormatterCache.set(key, formatter);
    }
    return formatter;
}

function getTimezoneOffset(
    date,
    timezone
) {

    const parts =
        getCachedDateTimeFormatter(
            "en-US",
            {
                timeZone:
                    timezone,

                year:
                    "numeric",

                month:
                    "2-digit",

                day:
                    "2-digit",

                hour:
                    "2-digit",

                minute:
                    "2-digit",

                second:
                    "2-digit",

                hourCycle:
                    "h23"
            }
        ).formatToParts(date);


    const values = {};


    parts.forEach(
        part => {

            if (
                part.type !==
                "literal"
            ) {

                values[
                    part.type
                ] =
                    Number(
                        part.value
                    );

            }

        }
    );


    const asUTC =
        Date.UTC(
            values.year,
            values.month - 1,
            values.day,
            values.hour,
            values.minute,
            values.second
        );


    return (
        asUTC -
        date.getTime()
    );

}



// ============================================
// CONVERTIR FECHA/HORA DEL EVENTO
// A SU INSTANTE REAL
// ============================================

function eventDateTimeToDate(
    eventDate,
    eventTime,
    timezone
) {

    if (
        !eventDate ||
        !eventTime
    ) {

        return null;

    }


    const [
        year,
        month,
        day
    ] =
        eventDate
            .split("-")
            .map(Number);


    const [
        hours,
        minutes
    ] =
        eventTime
            .split(":")
            .map(Number);


    // Fecha aproximada
    const approximateUTC =
        new Date(
            Date.UTC(
                year,
                month - 1,
                day,
                hours,
                minutes,
                0
            )
        );


    // Diferencia real de la zona
    const offset =
        getTimezoneOffset(
            approximateUTC,
            timezone ||
                "America/Lima"
        );


    // Instante UTC real
    return new Date(
        approximateUTC.getTime() -
        offset
    );

}



// ============================================
// OBTENER FECHA + HORA DEL EVENTO
// SEGÚN LA ZONA DEL LECTOR
// ============================================

function formatEventDateTime(
    eventDate,
    eventTime,
    eventTimezone
) {

    const eventDateTime =
        eventDateTimeToDate(
            eventDate,
            eventTime,
            eventTimezone
        );


    if (!eventDateTime) {

        return {

            date:
                "Sin fecha",

            time:
                "Sin hora"

        };

    }


    const viewerTimezone =
        Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone;


    const parts =
        getCachedDateTimeFormatter(
            "es-ES",
            {
                timeZone:
                    viewerTimezone,

                day:
                    "2-digit",

                month:
                    "2-digit",

                year:
                    "numeric",

                hour:
                    "2-digit",

                minute:
                    "2-digit",

                hour12:
                    true
            }
        ).formatToParts(
            eventDateTime
        );


    const values = {};


    parts.forEach(
        part => {

            if (
                part.type !==
                "literal"
            ) {

                values[
                    part.type
                ] =
                    part.value;

            }

        }
    );


    return {

        date:
            `${values.day}/${values.month}/${values.year}`,

        time:
            `${values.hour}:${values.minute} ${values.dayPeriod || ""}`

    };

}



// ============================================
// MOSTRAR HORA EN LA ZONA DEL USUARIO
// ============================================

function formatTime(
    time,
    eventDate = null,
    eventTimezone = "America/Lima"
) {

    if (!time) {

        return "Sin hora";

    }


    // Si no tenemos fecha
    if (!eventDate) {

        const [
            hours,
            minutes
        ] =
            time
                .split(":")
                .map(Number);


        const date =
            new Date();


        date.setHours(
            hours,
            minutes,
            0,
            0
        );


        return date.toLocaleTimeString(
            "es-ES",
            {
                hour:
                    "2-digit",

                minute:
                    "2-digit",

                hour12:
                    true
            }
        );

    }


    const eventDateTime =
        eventDateTimeToDate(
            eventDate,
            time,
            eventTimezone
        );


    if (!eventDateTime) {

        return "Sin hora";

    }


    const viewerTimezone =
        Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone;


    return getCachedDateTimeFormatter(
        "es-ES",
        {
            timeZone:
                viewerTimezone,

            hour:
                "2-digit",

            minute:
                "2-digit",

            hour12:
                true
        }
    ).format(
        eventDateTime
    );

}



// ============================================
// MOSTRAR HORA ORIGINAL DEL CREADOR
// ============================================

function formatTimeOriginal(
    time
) {

    if (!time) {

        return "Sin hora";

    }


    const [
        hours,
        minutes
    ] =
        time
            .split(":")
            .map(Number);


    const date =
        new Date();


    date.setHours(
        hours,
        minutes,
        0,
        0
    );


    return date.toLocaleTimeString(
        "es-ES",
        {
            hour:
                "2-digit",

            minute:
                "2-digit",

            hour12:
                true
        }
    );

}



// ============================================
// NOMBRE DE LA ZONA HORARIA
// ============================================

function formatTimezoneName(
    timezone
) {

    const names = {

        "America/Lima":
            "🇵🇪 Lima",

        "America/Bogota":
            "🇨🇴 Bogotá",

        "America/Mexico_City":
            "🇲🇽 Ciudad de México",

        "America/Santiago":
            "🇨🇱 Santiago",

        "America/Argentina/Buenos_Aires":
            "🇦🇷 Buenos Aires",

        "America/Sao_Paulo":
            "🇧🇷 São Paulo",

        "America/New_York":
            "🇺🇸 Nueva York",

        "America/Los_Angeles":
            "🇺🇸 Los Ángeles",

        "Europe/Madrid":
            "🇪🇸 Madrid",

        "Europe/Paris":
            "🇫🇷 París",

        "Europe/London":
            "🇬🇧 Londres"

    };


    return (
        names[timezone] ||
        timezone ||
        "Zona horaria desconocida"
    );

}



// ============================================
// EMOJIS / ÍCONOS DE ACTIVIDAD
// ============================================

function getEventIcon(
    type
) {

    const icons = {

        dungeon:
            "🗝️",

        quest:
            "🗺️",

        infinite_dreams:
            "🌀",

        commission:
            "📦",

        raid:
            "⚔️",

        farm:
            "💰",

        wanted:
            "📜",

        other:
            "🎲"

    };


    return (
        icons[type] ||
        "🎲"
    );

}



// ============================================
// PARTICIPANTES
// ============================================

function getEventParticipants(eventId) {
    return participantsByEvent.get(eventId) || [];
}


function isJoined(eventId) {
    return !!currentUser && joinedEventIds.has(eventId);
}


function escapeHTML(
    text
) {

    const div =
        document.createElement(
            "div"
        );


    div.textContent =
        text;


    return div.innerHTML;

}



// ============================================
// RENDERIZAR CALENDARIO
// SEGÚN LA ZONA HORARIA DEL LECTOR
// ============================================

function openCalendarEventDetails(eventData) {
    const existing = document.querySelector('.event-card[data-event-id="' + String(eventData.id) + '"]');
    const overlay = document.createElement('div');
    overlay.className = 'calendar-event-modal';
    overlay.id = 'calendarEventModal';
    const panel = document.createElement('div');
    panel.className = 'calendar-event-modal-panel';
    const header = document.createElement('div');
    header.className = 'calendar-event-modal-header';
    const heading = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = eventData.name || 'Actividad';
    const subtitle = document.createElement('p');
    subtitle.textContent = formatDate(new Date(eventData.event_date + 'T12:00:00')) + ' · ' + formatTime(eventData.event_time, eventData.event_date, eventData.timezone);
    heading.append(title, subtitle);
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'calendar-event-modal-close'; close.setAttribute('aria-label','Cerrar'); close.textContent = '×';
    header.append(heading, close);
    const content = document.createElement('div'); content.className = 'calendar-event-modal-body';
    if (existing) {
        const copy = existing.cloneNode(true);
        copy.classList.add('calendar-event-modal-card');
        content.appendChild(copy);
    } else {
        const type = document.createElement('div'); type.className = 'calendar-event-modal-type'; type.textContent = getEventIcon(eventData.type) + ' ' + (eventData.type || 'Actividad');
        const description = document.createElement('p'); description.className = 'calendar-event-modal-description'; description.textContent = eventData.description || 'Sin descripción adicional.';
        const details = document.createElement('div'); details.className = 'calendar-event-modal-facts';
        [[ 'FECHA', formatDate(new Date(eventData.event_date + 'T12:00:00')) ], [ 'HORA', formatTime(eventData.event_time, eventData.event_date, eventData.timezone) ], [ 'CUPOS', String(eventData.capacity || 'Sin límite') ], [ 'CREADOR', eventData.creator_name || 'No especificado' ]].forEach(([label,value]) => { const item=document.createElement('div'); item.className='calendar-event-modal-fact'; const small=document.createElement('span'); small.textContent=label; const strong=document.createElement('strong'); strong.textContent=value; item.append(small,strong); details.appendChild(item); });
        content.append(type, details, description);
    }
    panel.append(header, content); overlay.appendChild(panel); document.body.appendChild(overlay);
    const closeModal = () => { overlay.remove(); document.removeEventListener('keydown', onKeyDown); };
    const onKeyDown = e => { if (e.key === 'Escape') closeModal(); };
    close.addEventListener('click', closeModal); overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); }); document.addEventListener('keydown', onKeyDown);
    content.addEventListener('click', e => { if (e.target.closest('button')) setTimeout(() => { if (overlay.isConnected) closeModal(); }, 0); });
    close.focus();
}
function renderCalendar() {

    if (!calendar) {

        return;

    }


    calendar.innerHTML = "";

    // Agrupar las actividades una sola vez por fecha local del visitante.
    const viewerTimezone = getTimezone();
    const viewerDateFormatter = getCachedDateTimeFormatter("en-CA", {
        timeZone: viewerTimezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });
    const eventsByViewerDate = new Map();

    events.forEach(event => {
        if (!event.event_date || !event.event_time) return;

        const eventDateTime = eventDateTimeToDate(
            event.event_date,
            event.event_time,
            event.timezone
        );

        if (!eventDateTime) return;

        const viewerDate = viewerDateFormatter.format(eventDateTime);

        if (!eventsByViewerDate.has(viewerDate)) {
            eventsByViewerDate.set(viewerDate, []);
        }

        eventsByViewerDate.get(viewerDate).push(event);
    });


    const year =
        currentDate.getFullYear();


    const month =
        currentDate.getMonth();


    const firstDay =
        new Date(
            year,
            month,
            1
        );


    const lastDay =
        new Date(
            year,
            month + 1,
            0
        );


    let startDay =
        firstDay.getDay();


    if (
        startDay === 0
    ) {

        startDay = 7;

    }


    // ========================================
    // DÍAS VACÍOS
    // ========================================

    for (
        let i = 1;
        i < startDay;
        i++
    ) {

        const emptyDay =
            document.createElement(
                "div"
            );


        emptyDay.className =
            "day empty";


        calendar.appendChild(
            emptyDay
        );

    }


    // ========================================
    // DÍAS DEL MES
    // ========================================

    for (
        let day = 1;
        day <= lastDay.getDate();
        day++
    ) {

        const dayElement =
            document.createElement(
                "div"
            );


        dayElement.className =
            "day";


        const dateString =
            `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;


        // ====================================
        // ¿ES HOY?
        // ====================================

        const today =
            new Date();


        if (
            today.getFullYear() ===
                year &&

            today.getMonth() ===
                month &&

            today.getDate() ===
                day
        ) {

            dayElement.classList.add(
                "today"
            );

        }


        // ====================================
        // NÚMERO DEL DÍA
        // ====================================

        const dayNumber =
            document.createElement(
                "div"
            );


        dayNumber.className =
            "day-number";


        dayNumber.textContent =
            day;


        dayElement.appendChild(
            dayNumber
        );


        const dayEvents =
            eventsByViewerDate.get(dateString) || [];


        // ====================================
        // MOSTRAR EVENTOS
        // ====================================

        let expanded = false;

        function renderDayEvents() {
            dayElement.querySelectorAll(".calendar-event, .calendar-more-toggle").forEach(
                element => element.remove()
            );

            const visibleEvents = expanded ? dayEvents : dayEvents.slice(0, 3);

            visibleEvents.forEach(event => {
                const eventElement = document.createElement("div");
                eventElement.className = `calendar-event ${event.type}`;
                eventElement.title = `${formatTime(
                    event.event_time,
                    event.event_date,
                    event.timezone
                )} · ${event.name}`;
                eventElement.innerHTML = `
                    <span class="event-time">${formatTime(
                        event.event_time,
                        event.event_date,
                        event.timezone
                    )}</span>
                    <span class="calendar-event-icon">${getEventIcon(event.type)}</span>
                    <span class="calendar-event-name">${escapeHTML(event.name)}</span>
                `;
                eventElement.setAttribute('role', 'button');
                eventElement.setAttribute('tabindex', '0');
                eventElement.setAttribute('aria-label', 'Ver actividad: ' + event.name);
                const openDetails = () => openCalendarEventDetails(event);
                eventElement.addEventListener('click', openDetails);
                eventElement.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetails(); } });
                dayElement.appendChild(eventElement);
            });

            if (dayEvents.length > 3) {
                const toggle = document.createElement("button");
                toggle.className = "calendar-more-toggle";
                toggle.type = "button";
                toggle.textContent = expanded ? "−" : "+";
                toggle.setAttribute("aria-label", expanded ? "Mostrar menos actividades" : "Mostrar todas las actividades");
                toggle.title = toggle.getAttribute("aria-label");
                toggle.addEventListener("click", event => {
                    event.stopPropagation();
                    expanded = !expanded;
                    renderDayEvents();
                });
                dayElement.appendChild(toggle);
            }
        }

        renderDayEvents();


        calendar.appendChild(
            dayElement
        );

    }


    // ========================================
    // TÍTULO DEL MES
    // ========================================

    if (monthTitle) {

        monthTitle.textContent =
            currentDate.toLocaleDateString(
                "es-ES",
                {
                    month:
                        "long",

                    year:
                        "numeric"
                }
            );

    }

}


// ============================================
// MOSTRAR TARJETAS DE EVENTOS (CON FILTROS)
// ============================================

const EVENT_TYPE_NAMES = {
    dungeon: "Mazmorra",
    quest: "Misión",
    infinite_dreams: "Sueños Infinitos",
    commission: "Encargo de gremio",
    raid: "Raid",
    farm: "Farm / Drop",
    wanted: "Busca y Captura (ByC)",
    other: "Otros"
};

function renderEvents() {

    if (!eventsList) return;

    eventsList.innerHTML = "";

    const filteredEvents = events.filter(event => {

        const isPast = isPastEvent(
            event.event_date,
            event.event_time,
            event.timezone
        );

        if (
            currentViewFilter === "upcoming" &&
            isPast
        ) return false;

        if (
            currentViewFilter === "past" &&
            !isPast
        ) return false;

        if (
            currentViewFilter === "my_events" &&
            (!isJoined(event.id) || isPast)
        ) return false;

        if (
            currentCategoryFilter !== "all" &&
            event.type !== currentCategoryFilter
        ) {
            return false;
        }

        return true;

    });


    if (filteredEvents.length === 0) {

        let emptyMessage =
            "No hay eventos en esta categoría.";

        if (
            currentViewFilter === "my_events"
        ) {
            emptyMessage =
                "No te has apuntado a ningún evento próximo.";
        }

        if (
            currentViewFilter === "past"
        ) {
            emptyMessage =
                "No hay eventos pasados en el historial.";
        }

        eventsList.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #888;">
                <p style="font-size: 1.1rem;">
                    ${emptyMessage}
                </p>
            </div>
        `;

        return;
    }


    filteredEvents.forEach(event => {

        const card =
            document.createElement("div");


        const eventType =
            event.type || "other";


        card.className =
            `event-card ${eventType} type-${eventType}`;

        card.dataset.eventId = event.id;


        const isPast =
            isPastEvent(
                event.event_date,
                event.event_time,
                event.timezone
            );


        if (isPast) {
            card.classList.add(
                "event-past"
            );
        }


        const eventParticipants =
            getEventParticipants(
                event.id
            );


        const count =
            eventParticipants.length;

        const occupied =
            eventParticipants.filter(
                participant => participant.user_id !== event.user_id
            ).length;

        const available =
            Math.max(0, Number(event.capacity || 0) - occupied);


        const joined =
            isJoined(event.id);


        const isCreator =
            currentUser &&
            event.user_id === currentUser.id;


        // ========================================
        // PARTICIPANTES
        // ========================================

        let participantHTML = "";


        eventParticipants.forEach(
            participant => {

                const selectedCharacters=(participant.event_participant_characters||[]).map(item=>item.characters).filter(Boolean);
                const characterSummary=selectedCharacters.length?`<div class="participant-characters">${selectedCharacters.map(c=>`<span class="participant-character">${classIconMarkup(c.class_key,19)}<span>${escapeHTML(c.name||CLASS_NAMES[c.class_key]||"Personaje")}</span></span>`).join("")}</div>`:"";
                participantHTML += `
                    <div class="participant">
                        <span class="participant-player"><span class="participant-check">✓</span>${escapeHTML(participant.player_name || "Jugador")}</span>
                        ${characterSummary}
                    </div>
                `;

            }
        );


        if (
            eventParticipants.length === 0
        ) {

            participantHTML =
                `<div class="no-participants">
                    Todavía nadie se ha apuntado.
                </div>`;

        }


        // ========================================
        // BOTÓN PRINCIPAL
        // ========================================

        let buttonHTML;


        if (isPast) {

            buttonHTML =
                `<button
                    class="full-button"
                    disabled
                    style="opacity: 0.6;"
                >
                    🏁 Evento Finalizado
                </button>`;

        }

        else if (joined) {

            buttonHTML =
                `<button
                    class="leave-button"
                    onclick="leaveEvent(${event.id})"
                >
                    🔴 Retirarme
                </button>
                <button onclick="editEventCharacters(${event.id})" style="margin-top:6px;background:#51452f;color:#eee;border:1px solid #806b3f;border-radius:5px;padding:6px 10px;cursor:pointer">🧙 Editar personajes</button>`;

        }

        else if (
            occupied >= Number(event.capacity || 0)
        ) {

            buttonHTML =
                `<button
                    class="full-button"
                    disabled
                >
                    🚫 Completo
                </button>`;

        }

        else {

            buttonHTML =
                `<button
                    class="join-button"
                    onclick="joinEvent(${event.id})"
                >
                    🟢 Apuntarme
                </button>`;

        }


        // ========================================
        // BOTONES DEL CREADOR
        // ========================================

        let creatorButtonsHTML = "";

        if (isCreator) {
            creatorButtonsHTML = `
                <div class="creator-actions" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
                    <button class="results-manage-button" onclick="openEventResults(${event.id})" style="background:#806b3f;color:#fff;border:1px solid #a58a51;padding:6px 12px;border-radius:5px;cursor:pointer">📋 Registrar resultados</button>
                    ${!isPast ? `
                    <button class="edit-button" onclick="openEditModal(${event.id})" style="background-color:#f39c12;color:white;border:none;padding:6px 12px;border-radius:4px;cursor:pointer">✏️ Editar</button>
                    <button class="delete-button" onclick="deleteEvent(${event.id})" style="background-color:#e74c3c;color:white;border:none;padding:6px 12px;border-radius:4px;cursor:pointer">🗑️ Eliminar</button>
                    ` : ""}
                </div>
            `;
        }


        // ========================================
        // DATOS DEL EVENTO
        // ========================================

        const typeLabel =
            EVENT_TYPE_NAMES[eventType] ||
            eventType;


        const creatorName =
            event.creator_name ||
            "Usuario";


        // Hora original introducida por el creador
        const originalTime =
            formatTimeOriginal(
                event.event_time
            );


        // Zona horaria original
        const timezoneName =
            formatTimezoneName(
                event.timezone
            );


        // Hora convertida a la zona del visitante
        const viewerTime =
            formatTime(
                event.event_time,
                event.event_date,
                event.timezone
            );


        // ========================================
        // TARJETA
        // ========================================

        card.innerHTML = `

            <div class="event-card-header">

                <div>

                    <span
                        class="event-type-badge ${eventType}"
                    >
                        ${getEventIcon(event.type)}
                        ${typeLabel}
                    </span>


                    <h3>
                        ${escapeHTML(
                            event.name
                        )}
                    </h3>


                    <div class="event-info">

                        📅 ${
                            formatDate(
                                new Date(
                                    `${event.event_date}T12:00:00`
                                )
                            )
                        }

                        &nbsp;&nbsp;

                        🕐
                        <strong>
                            ${viewerTime}
                        </strong>

                        — Tu hora

                    </div>


                    <div
                        class="event-info"
                        style="
                            font-size: 0.9em;
                            opacity: 0.8;
                            margin-top: 3px;
                        "
                    >

                        📍 Hora original:
                        <strong>
                            ${originalTime}
                        </strong>

                        ${timezoneName}

                    </div>

                </div>


                <div class="capacity">
                    👥 Cupos disponibles: ${available}
                </div>

            </div>


            <div class="event-info">

                ${escapeHTML(
                    event.description || ""
                )}

            </div>


            <div
                class="event-info"
                style="margin-top: 6px;"
            >

                👑 Creado por:

                <strong>
                    ${escapeHTML(
                        creatorName
                    )}
                </strong>

            </div>


            <div class="participants-box">

                <strong>
                    📝 Inscritos: ${count}
                </strong>


                <div class="participants-list">

                    ${participantHTML}

                </div>

            </div>


            <div class="event-actions">

                ${buttonHTML}

                ${creatorButtonsHTML}

            </div>

        `;


        eventsList.appendChild(card);
        const inlineResults=document.createElement("div");inlineResults.className="event-inline-results";inlineResults.dataset.inlineResults=String(event.id);card.appendChild(inlineResults);void renderInlineEventResults(event.id,inlineResults);

    });

}




// Mostrar los resultados dentro de la tarjeta, sin abrir un panel aparte.
async function renderInlineEventResults(eventId,host){if(!host)return;const{data,error}=await supabaseClient.from("event_results").select("result_type,character_name,title,quantity,description").eq("event_id",eventId).order("created_at",{ascending:true}).order("id",{ascending:true});if(error){console.error("Error cargando resultados de la actividad:",eventId,error);host.innerHTML="";return;}if(!data?.length){host.innerHTML="";host.classList.remove("has-results");return;}const event=events.find(item=>Number(item.id)===Number(eventId)),target=wantedTargetName(event?.name),visibleRows=event?.type==="commission"?data.filter(row=>row.result_type!=="participation"):data,labels={participation:"Participación",item:"Objeto obtenido",achievement:"Logro conseguido",challenge:"Desafío completado",mission:"Misión completada",reward:"Recompensa obtenida",floor:"Piso completado",commission:"Encargo completado",objective:"Objetivo completado",capture:"ByC entregado",other:"Otro resultado",free:"Otro resultado"};host.classList.add("has-results");host.innerHTML='<div class="event-inline-results-title">📋 Resultados</div>'+visibleRows.map(row=>{const type=String(row.result_type||"other"),label=labels[type]||"Resultado",who=escapeHTML(row.character_name||"Sin usuario/personaje"),rawTitle=type==="commission"?event.name:type==="capture"&&(!row.title||row.title==="Objetivo capturado")?target:row.title,detail=type==="participation"?"":'<span class="event-inline-result-detail">'+escapeHTML(String(rawTitle||"").replace(/\\.(png|jpe?g|webp|gif)$/i,""))+(["item","reward"].includes(type)?" ×"+Number(row.quantity||1):"")+(row.description?" — "+escapeHTML(row.description):"")+'</span>';return '<div class="event-inline-result"><span class="event-inline-result-label">'+label+'</span><strong>'+who+'</strong>'+detail+'</div>'}).join("");}

// ============================================
// APUNTARSE A UN EVENTO
// ============================================

async function syncParticipantWithServer(eventId, type, characterIds = []) {
    const { data, error } = await supabaseClient.functions.invoke("discord-event", {
        body: { action: "web_sync_participant", event_id: eventId, type, character_ids: characterIds }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "No se pudo actualizar la inscripción.");
    if (data.discord_sync_error) console.warn("⚠️ La inscripción se guardó, pero Discord no pudo actualizarse:", data.discord_sync_error);
    return data;
}

async function notifyParticipantChange(eventId, type, participantName) {
    const { data, error } = await supabaseClient.functions.invoke("send-push", {
        body: {
            type,
            event_id: eventId,
            participant_user_id: currentUser.id,
            participant_name: participantName
        }
    });
    if (error || data?.error) console.warn("⚠️ No se pudo enviar la notificación Push:", error || data);
}

function wantedTargetName(name){const value=String(name||"").trim();return value.replace(/^(?:se busca|busca y captura|byc)\s*[:：–—-]\s*/i,"").trim()||value;}
async function openEventResults(eventId) {
const event=events.find(item=>Number(item.id)===Number(eventId));if(!event||!currentUser)return;
const isCreator=event.user_id===currentUser.id;
const resultTypes={dungeon:[["participation","Participación"],["item","Objeto"],["achievement","Logro"],["challenge","Desafío"]],quest:[["mission","Misión completada"],["reward","Recompensa obtenida"]],infinite_dreams:[["participation","Participación"],["item","Objeto"],["floor","Piso completado"]],commission:[["item","Objeto obtenido"],["achievement","Logro conseguido"],["challenge","Desafío completado"],["reward","Recompensa obtenida"],["objective","Objetivo completado"],["floor","Franja alcanzada"],["commission","Encargo completado"],["other","Otro resultado"]],raid:[["participation","Participación"],["item","Objeto"],["objective","Objetivo completado"]],farm:[["item","Objeto"],["participation","Participación"]],wanted:[["capture","ByC entregado"],["participation","Participación"],["item","Objeto obtenido"],["reward","Recompensa obtenida"],["other","Otro resultado"]],other:[["participation","Participación"],["item","Objeto"],["other","Otro"]]};
const options=resultTypes[event.type]||resultTypes.other,typeLabels=Object.fromEntries(options),modal=document.createElement("div");modal.className="results-modal";void supabaseClient.functions.invoke("discord-event",{body:{action:"update_message",event_id:eventId}}).then(({error})=>{if(error)console.warn("No se pudo sincronizar Discord al abrir resultados:",error)});
modal.innerHTML='<section class="results-panel"><header class="results-heading"><div><h2>📋 Resultados</h2><p>'+escapeHTML(event.name)+'</p></div><button type="button" data-close aria-label="Cerrar">×</button></header>'+(isCreator?'<form data-results-form><div class="results-form-heading"><strong>REGISTRAR RESULTADOS</strong><span>Una fila por cada usuario, personaje u objeto</span></div><div data-results-rows></div><button type="button" data-add-row class="results-add-row">＋ Agregar resultado</button><button type="submit" class="results-save">Guardar resultados</button></form>':'')+'<div class="results-list-heading">RESULTADOS REGISTRADOS</div><div data-results-list class="results-list"><span class="results-empty">Cargando resultados…</span></div></section>';
document.body.appendChild(modal);modal.querySelector("[data-close]").onclick=()=>modal.remove();modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()});
const form=modal.querySelector("[data-results-form]"),rowsHost=modal.querySelector("[data-results-rows]");
if(form){
const makeRow=(existing=null)=>{const row=document.createElement("div");row.className="result-entry-row";if(existing?.id)row.dataset.resultId=String(existing.id);row.innerHTML='<div class="result-entry-top"><label class="result-field result-type-field"><span>TIPO DE RESULTADO</span><select name="type">'+options.map(([v,l])=>'<option value="'+escapeHTML(v)+'">'+escapeHTML(l)+'</option>').join("")+'</select></label><button type="button" class="result-remove-row" title="Quitar fila" aria-label="Quitar fila">×</button></div><label class="result-field"><span>USUARIO / PERSONAJE</span><input name="character" maxlength="80" required placeholder="Nombre del usuario o personaje"></label><label class="result-field result-title-field"><span data-title-label>RESULTADO</span><input name="title" maxlength="180" autocomplete="off" placeholder="Nombre del resultado" required><div class="result-fixed-title" data-fixed-title hidden></div></label><label class="result-field"><span>DETALLES (OPCIONAL)</span><input name="description" maxlength="500" placeholder="Ej. misión completada, recompensa, quién inició la búsqueda..."></label><label class="result-field result-quantity-field" hidden><span>CANTIDAD</span><input name="quantity" type="number" min="1" max="9999" value="1"></label>';const type=row.querySelector('[name="type"]'),title=row.querySelector('[name="title"]'),titleField=row.querySelector(".result-title-field"),titleLabel=row.querySelector("[data-title-label]"),quantity=row.querySelector(".result-quantity-field");let timer=null,seq=0;const update=()=>{const participation=type.value==="participation",mission=type.value==="mission",commission=type.value==="commission",item=type.value==="item",fixedTitle=row.querySelector("[data-fixed-title]");titleField.hidden=participation||mission||commission;title.required=!participation&&!mission&&!commission;quantity.hidden=!(item||type.value==="reward");titleLabel.textContent=(typeLabels[type.value]||"Resultado").toUpperCase();title.placeholder=item?"Busca un objeto de Dofuspedia…":"Nombre del resultado";title.value=mission||commission?event.name:participation?(typeLabels[type.value]||"Participación"):type.value==="capture"?wantedTargetName(event.name):"";fixedTitle.hidden=!mission&&!commission;fixedTitle.textContent=mission||commission?event.name:"";row.querySelector(".result-suggestions")?.remove()};type.addEventListener("change",update);title.addEventListener("input",()=>{clearTimeout(timer);const request=++seq;row.querySelector(".result-suggestions")?.remove();if(type.value!=="item"||title.value.trim().length<2)return;const box=document.createElement("div");box.className="result-image-suggestions";box.innerHTML='<span class="result-image-loading">Buscando objetos…</span>';titleField.appendChild(box);timer=setTimeout(async()=>{try{const found=await window.EventImageEditor?.searchFileSuggestions(title.value.trim());if(request!==seq||type.value!=="item"||!box.isConnected)return;box.innerHTML="";if(!found?.length){box.innerHTML='<span class="result-image-loading">No se encontraron objetos. Puedes conservar el nombre escrito.</span>';return}found.forEach(file=>{const button=document.createElement("button");button.type="button";button.className="result-image-option";const name=document.createElement("span");name.textContent=String(file.title||"").replace(/^(File|Archivo):/i,"");button.append(name);button.addEventListener("click",()=>{title.value=String(file.title||"").replace(/^(File|Archivo):/i,"");box.remove()});box.append(button)})}catch(error){console.warn(error);if(request===seq&&box.isConnected)box.innerHTML='<span class="result-image-loading">No se pudo consultar Dofuspedia. Puedes escribir el nombre manualmente.</span>'}},300)});row.querySelector(".result-remove-row").addEventListener("click",()=>row.remove());update();if(existing){type.value=existing.result_type||"other";update();row.querySelector('[name="character"]').value=existing.character_name||"";title.value=existing.title&&existing.title!=="Objetivo capturado"?existing.title:type.value==="capture"?wantedTargetName(event.name):existing.title||"";row.querySelector('[name="description"]').value=existing.description||"";row.querySelector('[name="quantity"]').value=Number(existing.quantity)||1;}return row}
const addRow=()=>rowsHost.appendChild(makeRow());modal.querySelector("[data-add-row]").addEventListener("click",addRow);addRow();
form.addEventListener("submit",async e=>{e.preventDefault();const rows=[...rowsHost.querySelectorAll(".result-entry-row")];if(!rows.length){alert("Agrega al menos un resultado.");return}const payload=rows.map(row=>{const type=row.querySelector('[name="type"]').value,title=row.querySelector('[name="title"]').value.trim();return{result_type:type,character_name:row.querySelector('[name="character"]').value.trim(),title:type==="mission"||type==="commission"?event.name:type==="participation"?(typeLabels[type]||"Participación"):title,quantity:type==="item"||type==="reward"?Number(row.querySelector('[name="quantity"]').value)||1:1,description:row.querySelector('[name="description"]').value.trim(),result_id:Number(row.dataset.resultId)||null}});if(payload.some(r=>!r.character_name||!r.title)){alert("Completa el usuario/personaje y el resultado de todas las filas.");return}const save=form.querySelector(".results-save");save.disabled=true;save.textContent="Guardando resultados…";try{const updates=payload.filter(r=>r.result_id),additions=payload.filter(r=>!r.result_id);for(const result of updates){const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_update_result",event_id:eventId,...result}});if(error||data?.error)throw new Error(data?.error||error?.message||"No se pudo actualizar el resultado.");}if(additions.length){const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_save_results",event_id:eventId,results:additions}});if(error||data?.error)throw new Error(data?.error||error?.message||"No se pudieron guardar los resultados.");}rowsHost.innerHTML="";addRow();const heading=form.querySelector(".results-form-heading strong");if(heading)heading.textContent="REGISTRAR RESULTADOS";save.textContent="Guardar resultados";await refreshResults();const inline=document.querySelector('.event-card[data-event-id="'+eventId+'"] [data-inline-results]');if(inline)await renderInlineEventResults(eventId,inline);alert("✅ "+payload.length+" resultado(s) guardado(s).")}catch(error){console.error(error);alert(error.message||"No se pudieron guardar los resultados.")}finally{save.disabled=false;save.textContent="Guardar resultados"}});
}
async function refreshResults(){const list=modal.querySelector("[data-results-list]"),{data,error}=await supabaseClient.from("event_results").select("*").eq("event_id",eventId).order("created_at",{ascending:true}).order("id",{ascending:true});if(error){list.textContent="No se pudieron cargar los resultados.";console.error(error);return}if(!data?.length){list.innerHTML='<div class="results-empty">Todavía no hay resultados registrados.</div>';return}const legacy={mission:"Misión completada",achievement:"Logro conseguido",item:"Objeto",free:"Otro"},target=wantedTargetName(event.name),visibleRows=event.type==="commission"?data.filter(row=>row.result_type!=="participation"):data;list.innerHTML=visibleRows.map(row=>{const label=typeLabels[row.result_type]||legacy[row.result_type]||"Resultado",title=row.result_type==="commission"?event.name:row.result_type==="capture"&&(!row.title||row.title==="Objetivo capturado")?target:row.title||"";return '<article class="result-list-row"><div class="result-list-copy"><span>'+escapeHTML(label)+'</span><strong>'+escapeHTML(row.character_name||"Sin usuario/personaje")+'</strong>'+(row.result_type==="participation"?"":'<div>'+escapeHTML(title)+(["item","reward"].includes(row.result_type)?" ×"+Number(row.quantity||1):"")+(row.description?'<small>'+escapeHTML(row.description)+'</small>':"")+'</div>')+'</div>'+(isCreator?'<button type="button" data-edit-result="'+Number(row.id)+'" class="result-edit">Editar</button><button type="button" data-delete-result="'+Number(row.id)+'" class="result-delete">Eliminar</button>':"")+'</article>'}).join("");list.__resultData=data;if(!list.dataset.editHandler){list.dataset.editHandler="1";list.addEventListener("click",e=>{const button=e.target.closest("[data-edit-result]");if(!button)return;e.preventDefault();e.stopPropagation();const existing=(list.__resultData||[]).find(row=>Number(row.id)===Number(button.dataset.editResult));if(!existing||!form||!rowsHost)return;form.hidden=false;form.removeAttribute("hidden");form.style.setProperty("display","block","important");rowsHost.replaceChildren(makeRow(existing));const save=form.querySelector(".results-save");if(save)save.textContent="Guardar cambios";const heading=form.querySelector(".results-form-heading strong");if(heading)heading.textContent="EDITAR RESULTADO";const panel=modal.querySelector(".results-panel");if(panel)panel.scrollTo({top:0,behavior:"smooth"});setTimeout(()=>{const first=rowsHost.querySelector("[name=character]");if(first)first.focus({preventScroll:true});},80);},true);}list.querySelectorAll("[data-delete-result]").forEach(button=>button.addEventListener("click",async()=>{if(!confirm("¿Eliminar este resultado?"))return;button.disabled=true;const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_delete_result",event_id:eventId,result_id:Number(button.dataset.deleteResult)}});if(error||data?.error){alert(data?.error||error?.message||"No se pudo eliminar.");button.disabled=false;return}await refreshResults();const inline=document.querySelector('.event-card[data-event-id="'+eventId+'"] [data-inline-results]');if(inline)await renderInlineEventResults(eventId,inline)}))}
await refreshResults();const inline=document.querySelector('.event-card[data-event-id="'+eventId+'"] [data-inline-results]');if(inline)await renderInlineEventResults(eventId,inline);
}

const DOFUS_CLASSES=[["feca","Feca"],["osamodas","Osamodas"],["enutrof","Anutrof"],["sram","Sram"],["xelor","Xelor"],["ecaflip","Zurcarák"],["eniripsa","Aniripsa"],["iop","Yopuka"],["cra","Ocra"],["sadida","Sadida"],["sacrier","Sacrógrito"],["pandawa","Pandawa"],["rogue","Tymador"],["masqueraider","Zobal"],["foggernaut","Steamer"],["eliotrope","Selotrop"],["huppermage","Hipermago"],["ouginak","Uginak"],["forgelance","Forjalanza"],["belíade","Belíade"]].sort((a,b)=>a[1].localeCompare(b[1],"es",{sensitivity:"base"}));
const CLASS_NAMES=Object.fromEntries(DOFUS_CLASSES);
const CLASS_ICON_FILES={feca:"Feca",osamodas:"Osamodas",enutrof:"Anutrof",sram:"Sram",xelor:"Xelor",ecaflip:"Zuracarak",eniripsa:"Aniripsa",iop:"Yopuka",cra:"Ocra",sadida:"Sadida",sacrier:"Sacrogrito",pandawa:"Pandawa",rogue:"Tymador",masqueraider:"Zobal",foggernaut:"Steamer",eliotrope:"Selotrop",huppermage:"Hipermago",ouginak:"Uginak",forgelance:"Forjalanza","belíade":"Beliade"};function classIconUrl(key){const file=CLASS_ICON_FILES[key];return file?"./assets/icons/"+file+".png":""}
function classIconMarkup(key,size=30){const name=CLASS_NAMES[key]||"Clase";const fallback=name.slice(0,2).toUpperCase();return '<span class="class-icon-wrap" style="display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;width:'+size+'px;height:'+size+'px;flex:0 0 auto"><img src="'+classIconUrl(key)+'" alt="" loading="lazy" style="display:block;width:100%;height:100%;object-fit:contain" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'"><span class="class-icon-fallback" style="display:none;width:100%;height:100%;align-items:center;justify-content:center">'+fallback+'</span></span>'}
async function loadMyCharacters(){if(!currentUser)return[];const{data,error}=await supabaseClient.from("characters").select("id,name,class_key").eq("user_id",currentUser.id).order("name");if(error)throw error;return data||[]}
async function openCharactersManager(){if(!currentUser)return;const overlay=document.createElement("div");overlay.className="characters-modal";overlay.innerHTML='<div class="characters-panel"><div class="characters-heading"><div><h2>Mis clases</h2><p>Añade una fila por cada personaje. Puedes repetir la misma clase.</p></div><button type="button" class="characters-close" aria-label="Cerrar">×</button></div><div class="class-select-list"></div><button type="button" class="class-add-button">＋ Agregar clase</button><div class="characters-actions"><button type="button" class="characters-save">Guardar clases</button></div></div>';document.body.appendChild(overlay);const close=()=>overlay.remove();overlay.querySelector(".characters-close").onclick=close;overlay.addEventListener("click",e=>{if(e.target===overlay)close()});const list=overlay.querySelector(".class-select-list"),add=overlay.querySelector(".class-add-button"),save=overlay.querySelector(".characters-save");let characters=[];const addRow=(key="")=>{const row=document.createElement("div");row.className="class-select-row";const select=document.createElement("select");select.className="class-select";select.setAttribute("aria-label","Elegir clase");select.hidden=true;select.innerHTML='<option value="">Selecciona una clase</option>'+DOFUS_CLASSES.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join("");select.value=key;const picker=document.createElement("div");picker.className="class-picker";const trigger=document.createElement("button");trigger.type="button";trigger.className="class-picker-trigger";trigger.setAttribute("aria-label","Elegir clase");const label=document.createElement("span");label.className="class-picker-label";const menu=document.createElement("div");menu.className="class-picker-menu";menu.hidden=true;const update=()=>{const name=CLASS_NAMES[select.value];label.innerHTML=select.value?classIconMarkup(select.value,28)+'<span>'+name+'</span>':'<span class="class-picker-placeholder">Selecciona una clase</span>';trigger.classList.toggle("has-value",!!select.value)};DOFUS_CLASSES.forEach(([id,name])=>{const option=document.createElement("button");option.type="button";option.className="class-picker-option";option.innerHTML=classIconMarkup(id,26)+'<span>'+name+'</span>';option.onclick=()=>{select.value=id;update();menu.hidden=true;trigger.setAttribute("aria-expanded","false")};menu.appendChild(option)});trigger.append(label);trigger.setAttribute("aria-expanded","false");trigger.onclick=()=>{const opening=menu.hidden;list.querySelectorAll(".class-picker-menu").forEach(m=>m.hidden=true);list.querySelectorAll(".class-picker-trigger").forEach(b=>b.setAttribute("aria-expanded","false"));menu.hidden=!opening;trigger.setAttribute("aria-expanded",String(opening))};picker.append(trigger,menu);const remove=document.createElement("button");remove.type="button";remove.className="class-remove-button";remove.textContent="×";remove.title="Eliminar esta clase";remove.setAttribute("aria-label","Eliminar esta clase");remove.onclick=()=>{row.remove();if(!list.children.length)addRow()};row.append(select,picker,remove);list.appendChild(row);update()};try{characters=await loadMyCharacters();characters.forEach(c=>addRow(c.class_key));if(!characters.length)addRow()}catch(e){console.error(e);list.textContent="No se pudieron cargar tus clases.";return}add.onclick=()=>addRow();save.onclick=async()=>{const wanted=[...list.querySelectorAll(".class-select")].map(s=>s.value).filter(Boolean);save.disabled=true;save.textContent="Guardando...";add.disabled=true;try{for(const[key,name]of DOFUS_CLASSES){const existing=characters.filter(c=>c.class_key===key),count=wanted.filter(k=>k===key).length;if(existing.length>count){for(const c of existing.slice(count)){const{error}=await supabaseClient.from("characters").delete().eq("id",c.id).eq("user_id",currentUser.id);if(error)throw error}}else if(existing.length<count){for(let n=existing.length;n<count;n++){let label=name,suffix=2;while(characters.some(c=>c.name===label)){label=name+" "+suffix++}const{error}=await supabaseClient.from("characters").insert({user_id:currentUser.id,class_key:key,name:label});if(error)throw error;characters.push({name:label,class_key:key})}}}close();await loadEvents()}catch(e){console.error(e);alert(e.message||"No se pudieron guardar las clases.");save.disabled=false;save.textContent="Guardar clases";add.disabled=false}}}async function openEventCharacterPicker(selectedIds=[]){const chars=await loadMyCharacters();if(!chars.length){alert("Primero registra tus personajes en «Mis personajes».");await openCharactersManager();return null}return new Promise(resolve=>{const overlay=document.createElement("div");overlay.className="characters-modal";const seen=new Map();overlay.innerHTML='<div class="characters-panel"><h2>Personajes que participarán</h2><p>Selecciona los personajes de esta actividad.</p><div class="characters-list">'+chars.map(c=>{const n=(seen.get(c.class_key)||0)+1;seen.set(c.class_key,n);const name=CLASS_NAMES[c.class_key]||"Clase";return '<label class="character-pick"><input type="checkbox" value="'+c.id+'" '+(selectedIds.map(String).includes(String(c.id))?"checked":"")+'>'+classIconMarkup(c.class_key,28)+'<span class="character-pick-index" title="'+name+'">'+name+(seen.get(c.class_key)>1?" "+n:"")+'</span></label>'}).join("")+'</div><div class="characters-actions"><button type="button" class="characters-cancel">Cancelar</button><button type="button" class="characters-save">Confirmar</button></div></div>';document.body.appendChild(overlay);const done=v=>{overlay.remove();resolve(v)};overlay.querySelector(".characters-cancel").onclick=()=>done(null);overlay.addEventListener("click",e=>{if(e.target===overlay)done(null)});overlay.querySelector(".characters-save").onclick=()=>done([...overlay.querySelectorAll('input[type="checkbox"]:checked')].map(x=>Number(x.value)))})}
async function editEventCharacters(eventId){try{const{data:p,error}=await supabaseClient.from("event_participant_characters").select("character_id").eq("event_id",eventId).eq("user_id",currentUser.id);if(error)throw error;const selected=await openEventCharacterPicker((p||[]).map(x=>x.character_id));if(selected===null)return;await syncParticipantWithServer(eventId,"join",selected);await loadEvents()}catch(e){alert(e.message||"No se pudieron actualizar los personajes.")}}
async function joinEvent(eventId) {
    if (!currentUser) {
        alert("No estás conectado.");
        return;
    }
    window.__participantActionPending ||= new Set();
    if (window.__participantActionPending.has(eventId)) return;
    window.__participantActionPending.add(eventId);
    try {
        const playerName = currentProfile?.player_name ||
            currentUser.user_metadata?.full_name ||
            currentUser.user_metadata?.username || "Jugador";
        const selectedCharacters=await openEventCharacterPicker();
        if(selectedCharacters===null)return;
        await syncParticipantWithServer(eventId, "join", selectedCharacters);
        await notifyParticipantChange(eventId, "participant_joined", playerName);
        await loadEvents();
    } catch (error) {
        console.error("❌ Error al apuntarse:", error);
        alert(error.message || "No se pudo registrar tu participación.");
        await loadEvents();
    } finally {
        window.__participantActionPending.delete(eventId);
    }
}

async function leaveEvent(eventId) {
    if (!currentUser) return;
    window.__participantActionPending ||= new Set();
    if (window.__participantActionPending.has(eventId)) return;
    window.__participantActionPending.add(eventId);
    try {
        const { data: participation } = await supabaseClient
            .from("event_participants")
            .select("player_name")
            .eq("event_id", eventId)
            .eq("user_id", currentUser.id)
            .maybeSingle();
        const participantName = participation?.player_name || currentProfile?.player_name || "Un jugador";
        await syncParticipantWithServer(eventId, "leave");
        await notifyParticipantChange(eventId, "participant_left", participantName);
        await loadEvents();
    } catch (error) {
        console.error("❌ Error al retirarse:", error);
        alert(error.message || "No se pudo cancelar la inscripción.");
        await loadEvents();
    } finally {
        window.__participantActionPending.delete(eventId);
    }
}

// ============================================
// ELIMINAR UN EVENTO
// ============================================

async function deleteEvent(eventId) {
    if (!confirm("¿Estás seguro de que deseas eliminar este evento?")) {
        return;
    }

    await supabaseClient
        .from("event_participants")
        .delete()
        .eq("event_id", eventId);

    const { error } = await supabaseClient
        .from("events")
        .delete()
        .eq("id", eventId);

    if (error) {
        console.error("Error eliminando evento:", error);
        alert("No se pudo eliminar el evento.");
        return;
    }

    await loadEvents();
}


// ============================================
// ABRIR MODAL PARA EDITAR EVENTO
// ============================================

function openEditModal(eventId) {
    const event = events.find(e => e.id === eventId);
    if (!event) return;

    editingEventId = eventId;
    const creatorOption = document.getElementById("creatorCharactersOption");
    if (creatorOption) creatorOption.hidden = true;

    document.getElementById("eventName").value = event.name;
    document.getElementById("eventType").value = event.type;
    document.getElementById("eventDate").value = event.event_date;
    document.getElementById("eventTime").value = event.event_time;
    document.getElementById("eventCapacity").value = event.capacity;
    document.getElementById("eventDescription").value = event.description || "";

    const modalTitle = eventModal.querySelector("h2");
    if (modalTitle) modalTitle.textContent = "✏️ Editar Evento";

    eventModal.classList.remove("hidden");
}


// ============================================
// RETIRARSE DE UN EVENTO
// ============================================

async function leaveEvent(eventId) {
    if (!currentUser) return;

    // 1. Eliminar de Supabase directamente desde la Web
    const { error: dbError } = await supabaseClient
        .from("event_participants")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", currentUser.id);

    if (dbError) {
        console.error("❌ Error al retirarse:", dbError);
        alert("No se pudo cancelar la inscripción.");
        return;
    }

    // 2. Notificar a la Edge Function para actualizar Discord
    try {

    const {
        data: discordData,
        error: discordError
    } = await supabaseClient.functions.invoke(
        "discord-event",
        {
            body: {
                action: "update_message",
                event_id: eventId
            }
        }
    );

    console.log("📢 Respuesta discord-event:", {
        data: discordData,
        error: discordError
    });

} catch (syncErr) {

    console.error(
        "❌ Error llamando a discord-event:",
        syncErr
    );

}
    await loadEvents();
}

// ============================================
// LISTENERS / EVENTOS
// ============================================

if (changeNameButton) {
    changeNameButton.addEventListener(
        "click",
        changePlayerName
    );
}

// ============================================
// ABRIR MODAL CREAR ACTIVIDAD
// ============================================

if (addEventButton) {

    addEventButton.addEventListener("click", () => {

        console.log("🟢 Abriendo formulario de nueva actividad.");

        editingEventId = null;
        creatorSelectedCharacterIds = null;
        const creatorSummary = document.getElementById("creatorCharactersSummary");
        if (creatorSummary) creatorSummary.textContent = "Por defecto se incluirán todos tus personajes.";
        const creatorButton = document.getElementById("creatorCharactersButton");
        if (creatorButton) creatorButton.textContent = "Elegir personajes";
        const creatorOption = document.getElementById("creatorCharactersOption");
        if (creatorOption) creatorOption.hidden = false;

        eventForm.reset();

        document.getElementById("eventCapacity").value = 8;

        const modalTitle = eventModal.querySelector("h2");

        if (modalTitle) {
            modalTitle.textContent = "➕ Crear actividad";
        }

        eventModal.classList.remove("hidden");
        window.EventImageEditor?.openDraftPreview();

    });

}


// ============================================
// CERRAR MODAL
// ============================================

if (closeModal) {

    closeModal.addEventListener("click", () => {

        console.log("🔴 Cerrando formulario.");

        editingEventId = null;
        creatorSelectedCharacterIds = null;
        const creatorOption = document.getElementById("creatorCharactersOption");
        if (creatorOption) creatorOption.hidden = false;

        eventModal.classList.add("hidden");

        eventForm.reset();

        document.getElementById("eventCapacity").value = 8;
        window.EventImageEditor?.closeDraftPreview();

    });

}

// ============================================
// CREAR / EDITAR EVENTO DESDE LA WEB
// ============================================

if (eventForm) {

    console.log("🟢 Registrando listener del formulario...");
    eventForm.addEventListener("click", (e) => {
        console.log("🖱️ CLICK:", e.target);
    });

    eventForm.addEventListener("submit", async (e) => {

        e.preventDefault();

        console.log("🟢🟢 SUBMIT DETECTADO");

        if (!currentUser) {
            alert("No estás conectado.");
            return;
        }

        const name = document
            .getElementById("eventName")
            .value
            .trim();

        const type = document
            .getElementById("eventType")
            .value;

        const date = document
            .getElementById("eventDate")
            .value;

        const time = document
            .getElementById("eventTime")
            .value;

        const capacity = Number(
            document.getElementById("eventCapacity").value
        );

        const description = document
            .getElementById("eventDescription")
            .value
            .trim();

        if (!name || !type || !date || !time || !capacity) {
            alert("Completa todos los campos obligatorios.");
            return;
        }

        const submitButton =
            eventForm.querySelector(".submit-button");

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Guardando...";
        }

        try {

            // ========================================
            // EDITAR EVENTO
            // ========================================

            if (editingEventId) {

                const { error } = await supabaseClient
                    .from("events")
                    .update({
                        name: name,
                        type: type,
                        event_date: date,
                        event_time: time,
                        capacity: capacity,
                        description: description,
                        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
                    })
                    .eq("id", editingEventId)
                    .eq("user_id", currentUser.id);

                if (error) {
                    console.error(
                        "❌ Error editando evento:",
                        error
                    );

                    alert(
                        "No se pudo editar la actividad."
                    );

                    return;
                }

                console.log("✅ Evento actualizado.");

                alert(
                    "✅ Actividad actualizada correctamente."
                );

                // Notificar a Discord la edición del evento
                try {
                    await supabaseClient.functions.invoke("discord-event", {
                        body: { action: "update_message", event_id: editingEventId }
                    });
                } catch (discordErr) {
                    console.warn("⚠️ Error actualizando Discord al editar:", discordErr);
                }

            }

            // ========================================
            // CREAR EVENTO NUEVO
            // ========================================

            else {

                const {
                    data,
                    error
                } = await supabaseClient
                    .from("events")
                    .insert({
                        user_id: currentUser.id,
                        name: name,
                        type: type,
                        event_date: date,
                        event_time: time,
                        capacity: capacity,
                        description: description,
                        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
                    })
                    .select()
                    .single();

                if (error) {

                    console.error(
                        "❌ Error creando evento:",
                        error
                    );

                    alert(
                        "No se pudo crear la actividad."
                    );

                    return;
                }

                console.log(
                    "✅ Evento creado:",
                    data
                );
                window.__calendarNewEventId = data.id;
                const discordRetryKey = "discord-publication-retry-" + data.id;
                discordPublicationRetries.add(String(data.id));
                sessionStorage.setItem(discordRetryKey, String(Date.now()));
                window.EventImageEditor?.promoteDraft(data);
                void window.EventImageEditor?.savePreset(data);
                // ====================================
                // APUNTAR AUTOMÁTICAMENTE AL CREADOR
                // ====================================

                const {
                    error: participantError
                } = await supabaseClient
                    .from("event_participants")
                    .upsert(
                        {
                            event_id: data.id,
                            user_id: currentUser.id,
                            player_name: currentProfile?.player_name || null
                        },
                        {
                            onConflict: "event_id,user_id"
                        }
                    );

                if (participantError) {
                    console.error("❌ Error apuntando al creador:", participantError);
                    alert("⚠️ La actividad se creó, pero no se pudo registrar tu inscripción.");
                } else {
                    let creatorCharacterLinks = [];
                    try {
                        const creatorCharacters = await loadMyCharacters();
                        const selectedCreatorCharacters = creatorSelectedCharacterIds === null
                            ? creatorCharacters
                            : creatorCharacters.filter(character => creatorSelectedCharacterIds.includes(Number(character.id)));
                        if (selectedCreatorCharacters.length) {
                            const { data: linkedCharacters, error: characterLinkError } = await supabaseClient
                                .from("event_participant_characters")
                                .insert(selectedCreatorCharacters.map(character => ({
                                    event_id: data.id,
                                    user_id: currentUser.id,
                                    character_id: character.id
                                })))
                                .select("character_id,characters(id,name,class_key)");
                            if (characterLinkError) throw characterLinkError;
                            creatorCharacterLinks = linkedCharacters || [];
                        }
                    } catch (characterError) {
                        console.error("❌ No se pudieron vincular automáticamente los personajes del creador:", characterError);
                        alert("La actividad se creó, pero no se pudieron añadir tus personajes. Puedes volver a intentarlo desde «Editar personajes».");
                    }

                    const newParticipant = {
                        event_id: data.id,
                        user_id: currentUser.id,
                        player_name: currentProfile?.player_name || null,
                        event_participant_characters: creatorCharacterLinks
                    };
                    participants = participants.filter(item =>
                        !(String(item.event_id) === String(data.id) && item.user_id === currentUser.id)
                    );
                    participants.push(newParticipant);
                    rebuildParticipantIndex();
                    try {
                        localStorage.setItem("event_participants", JSON.stringify(participants));
                    } catch (cacheError) {
                        console.warn("No se pudo actualizar la caché de participantes:", cacheError);
                    }
                    console.log("🟢 Creador apuntado automáticamente:", {
                        event_id: data.id,
                        user_id: currentUser.id
                    });
                }

                // Mostrar la actividad inmediatamente, sin esperar a Discord.
                data.creator_name = currentProfile?.player_name || "Usuario";
                events = events.filter(item => String(item.id) !== String(data.id));
                events.push(data);
                events.sort((a, b) => {
                    const dateA = String(a.event_date || "") + " " + String(a.event_time || "");
                    const dateB = String(b.event_date || "") + " " + String(b.event_time || "");
                    return dateA.localeCompare(dateB);
                });
                try {
                    localStorage.setItem("events", JSON.stringify(events));
                } catch (cacheError) {
                    console.warn("No se pudo actualizar la caché de eventos:", cacheError);
                }
                renderCalendar();
                renderEvents();

                alert("✅ Actividad creada correctamente.");

                // La miniatura y el aviso de Discord se procesan en segundo plano.
                void (async () => {
                    let discordPublished = false;
                    let discordThumbnailUrl = null;
                    try {
                        const discordThumbnailBase64 =
                            await window.EventImageEditor?.exportDiscordThumbnail(data.id) || null;
                        if (discordThumbnailBase64) {
                            const { data: thumbnailData, error: thumbnailError } =
                                await supabaseClient.functions.invoke("discord-event", {
                                    body: {
                                        action: "upload_thumbnail",
                                        event_id: data.id,
                                        thumbnail_base64: discordThumbnailBase64
                                    }
                                });
                            if (thumbnailError) throw thumbnailError;
                            discordThumbnailUrl = thumbnailData?.url || null;
                        }
                    } catch (imageError) {
                        console.warn("⚠️ No se pudo preparar o subir la miniatura de Discord:", imageError);
                    }

                    try {
                        const { data: discordData, error: discordError } =
                            await supabaseClient.functions.invoke("discord-event", {
                                body: {
                                    ...data,
                                    player_name: currentProfile?.player_name || null,
                                    discord_thumbnail_url: discordThumbnailUrl
                                }
                            });
                        if (discordError || discordData?.error || !discordData?.success) {
                            const reason = discordData?.error || discordError?.message || "Discord no confirmó la publicación.";
                            console.error("⚠️ Error publicando en Discord:", discordError || discordData);
                            alert("La actividad se creó, pero no se publicó en Discord. Motivo: " + reason);
                        } else {
                            discordPublished = true;
                            sessionStorage.setItem(discordRetryKey, "done");
                            console.log("📢 Discord respondió:", discordData);
                            const { data: refreshed } = await supabaseClient.from("events").select("*").eq("id", data.id).maybeSingle();
                            if (refreshed) {
                                events = events.map(item => String(item.id) === String(data.id) ? { ...item, ...refreshed } : item);
                                localStorage.setItem("events", JSON.stringify(events));
                            }
                        }
                    } catch (discordError) {
                        console.error("⚠️ Error enviando a Discord:", discordError);
                    } finally {
                        discordPublicationRetries.delete(String(data.id));
                        if (!discordPublished) sessionStorage.removeItem(discordRetryKey);
                    }
                })();
            }

            // ========================================
            // LIMPIAR
            // ========================================

            editingEventId = null;

            if (eventModal) {
                eventModal.classList.add("hidden");
            }

            eventForm.reset();

            document.getElementById(
                "eventCapacity"
            ).value = 8;

            const modalTitle =
                eventModal?.querySelector("h2");

            if (modalTitle) {
                modalTitle.textContent =
                    "➕ Nueva Actividad";
            }

            // ========================================
            // RECARGAR EVENTOS
            // ========================================

            if (window.__calendarNewEventId) {
                const createdEventId = window.__calendarNewEventId;
                window.__calendarNewEventId = null;
                window.dispatchEvent(new CustomEvent("calendar:event-created", { detail: { eventId: createdEventId } }));
                // Sincronizar con Supabase en segundo plano; la tarjeta ya está visible.
                void loadEvents().then(() => {
                    window.dispatchEvent(new CustomEvent("calendar:event-created", { detail: { eventId: createdEventId } }));
                }).catch(error => {
                    console.warn("No se pudo sincronizar la lista tras crear la actividad:", error);
                });
            } else {
                await loadEvents();
            }

        } catch (error) {

            console.error(
                "❌ Error procesando formulario:",
                error
            );

            alert(
                "Ocurrió un error inesperado."
            );

        } finally {

            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent =
                    "Crear actividad";
            }

        }

    });

}

// ============================================
// BOTÓN DISCORD
// ============================================

const discordButton = document.getElementById("discordButton");

if (discordButton) {
    discordButton.addEventListener("click", connectDiscord);
}

// ============================================
// CONECTAR DISCORD CON SUPABASE AUTH
// ============================================

async function connectDiscord() {
    const { data: { session }, error: sessionError } =
        await supabaseClient.auth.getSession();

    if (sessionError || !session?.user) {
        console.error("No hay sesión disponible para conectar Discord:", sessionError);
        alert("No se pudo identificar tu sesión. Recarga el calendario e inténtalo de nuevo.");
        return;
    }

    const hasDiscordIdentity = session.user.identities?.some(
        identity => identity.provider === "discord"
    );

    if (hasDiscordIdentity) {
        console.log("Discord ya está conectado en esta sesión.");
        return;
    }

    const options = {
        redirectTo: window.location.origin + window.location.pathname,
        scopes: "identify email"
    };

    let authRequest;

    if (currentProfile?.discord_id) {
        const { data: identityCheck, error: identityCheckError } =
            await supabaseClient.functions.invoke("discord-oauth", {
                body: {
                    action: "check_native_identity",
                    discord_id: currentProfile.discord_id
                }
            });

        if (identityCheckError || !identityCheck?.success) {
            console.error("No se pudo verificar el perfil principal:", identityCheckError);
            alert("No se pudo verificar tu cuenta de Discord. Inténtalo de nuevo.");
            return;
        }

        if (
            identityCheck.account_user_id &&
            identityCheck.account_user_id !== session.user.id
        ) {
            if (!identityCheck.native_linked) {
                alert("Primero conecta Discord desde el dispositivo que conserva tu perfil principal. Después podrás entrar desde este dispositivo.");
                return;
            }

            // El Discord ya está vinculado al usuario principal:
            // iniciamos sesión con esa identidad, sin enlazarla al perfil duplicado.
            authRequest = supabaseClient.auth.signInWithOAuth({
                provider: "discord",
                options
            });
        } else {
            // Este dispositivo conserva el UUID principal.
            authRequest = supabaseClient.auth.linkIdentity({
                provider: "discord",
                options
            });
        }
    } else {
        // Perfil nuevo o sin Discord anterior.
        authRequest = currentProfile
            ? supabaseClient.auth.linkIdentity({ provider: "discord", options })
            : supabaseClient.auth.signInWithOAuth({ provider: "discord", options });
    }

    const { error } = await authRequest;

    if (error) {
        console.error("Error autenticando con Discord:", error);
        alert("No se pudo conectar Discord. Comprueba que el proveedor esté configurado en Supabase.");
    }
}

// ============================================
// ESCUCHAR CAMBIOS EN TIEMPO REAL (SUSCRIPCIÓN)
// ============================================

function subscribeToRealtime() {
    supabaseClient
        .channel('schema-db-changes')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'event_participants' },
            async (payload) => {
                console.log("🔄 Cambio detectado en participantes, actualizando lista...", payload);
                await loadParticipants();
                renderEvents();
            }
        )
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'events' },
            async (payload) => {
                console.log("🔄 Cambio detectado en eventos, recargando...", payload);
                await loadEvents();
            }
        )
        .subscribe();
}

// ============================================
// REGISTRAR SERVICE WORKER
// ============================================

async function registerServiceWorker() {

    if (!("serviceWorker" in navigator)) {
        console.error("❌ Service Worker no soportado.");
        return;
    }

    try {

        const registration =
            await navigator.serviceWorker.register("./sw.js?v=20261206-3");

        console.log(
            "✅ Service Worker registrado:",
            registration.scope
        );

    } catch (error) {

        console.error(
            "❌ Error registrando Service Worker:",
            error
        );

    }
}

// ============================================
// INICIAR APLICACIÓN
// ============================================

async function initApp() {

    console.log("🚀 Iniciando Calendario WabbitAPP...");

    // Si Supabase rechaza la vinculación porque Discord ya pertenece
    // a otra cuenta, iniciar sesión con esa identidad existente.
    const authCallbackParams = new URLSearchParams(window.location.hash.slice(1));

    if (authCallbackParams.get("error_code") === "identity_already_exists") {
        window.history.replaceState(
            {},
            document.title,
            window.location.pathname + window.location.search
        );

        const { error } = await supabaseClient.auth.signInWithOAuth({
            provider: "discord",
            options: {
                redirectTo: window.location.origin + window.location.pathname,
                scopes: "identify email"
            }
        });

        if (error) {
            console.error("No se pudo iniciar sesión con Discord:", error);
            alert("Discord ya está vinculado a otra cuenta, pero no se pudo iniciar sesión. Inténtalo de nuevo.");
        }

        return;
    }

    // 1. Comprobar / crear sesión anónima
    const loggedIn = await loginAnonymous();

    if (!loggedIn) {
        console.error("❌ No se pudo iniciar sesión.");
        return;
    }

    console.log("✅ Usuario listo:", currentUser.id);

    // Cargar perfil, calendario y Service Worker en paralelo.
    // Ninguna tarea secundaria debe retrasar la aparición de las actividades.
    const profileTask = loadProfile().catch(error => {
        console.error("Error cargando el perfil:", error);
    });

    const eventsTask = loadEvents().catch(error => {
        console.error("Error cargando el calendario:", error);
    });

    const serviceWorkerTask = registerServiceWorker()
        .then(() => {
            if ("Notification" in window && Notification.permission === "granted") {
                return subscribeToPush(true);
            }
        })
        .catch(error => {
            console.error("Error preparando notificaciones:", error);
        });

    // Estos elementos no necesitan esperar a las consultas de Supabase.
    showTimezone();
    updateNotificationButton();
    subscribeToRealtime();

    await eventsTask;

    console.log("✅ Calendario iniciado. Perfil y notificaciones continúan en segundo plano.");
}


// ============================================
// ARRANCAR CUANDO CARGUE LA PÁGINA
// ============================================

console.log("✅ app.js llegó hasta el final");

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("manageCharactersButton")?.addEventListener("click", openCharactersManager);
    document.getElementById("creatorCharactersButton")?.addEventListener("click", async () => {
        const button = document.getElementById("creatorCharactersButton");
        const summary = document.getElementById("creatorCharactersSummary");
        if (!button) return;
        button.disabled = true;
        try {
            const characters = await loadMyCharacters();
            if (!characters.length) {
                await openEventCharacterPicker();
                return;
            }
            const initial = creatorSelectedCharacterIds === null ? characters.map(character => character.id) : creatorSelectedCharacterIds;
            const selected = await openEventCharacterPicker(initial);
            if (selected === null) return;
            creatorSelectedCharacterIds = selected;
            const selectedCharacters = characters.filter(character => selected.includes(Number(character.id)));
            summary.textContent = selectedCharacters.length ? selectedCharacters.map(character => character.name).join(" · ") : "No llevarás personajes.";
            button.textContent = "Editar selección";
        } catch (error) {
            console.error("No se pudo elegir los personajes del creador:", error);
            alert(error.message || "No se pudieron cargar tus personajes.");
        } finally {
            button.disabled = false;
        }
    });
    initApp();
});
