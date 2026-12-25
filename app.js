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
    const hasDiscordIdentity = session?.user?.identities?.some(
        identity => identity.provider === "discord"
    );

    if (btnConectarDiscord) {
        btnConectarDiscord.style.display = hasDiscordIdentity ? "none" : "block";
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
    console.timeEnd("⏱️ loadEvents");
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
        .select("*,event_participant_characters(characters(name,class_key))");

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

function getTimezoneOffset(
    date,
    timezone
) {

    const parts =
        new Intl.DateTimeFormat(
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
        new Intl.DateTimeFormat(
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


    return new Intl.DateTimeFormat(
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

function renderCalendar() {

    if (!calendar) {

        return;

    }


    calendar.innerHTML = "";

    // Agrupar las actividades una sola vez por fecha local del visitante.
    const viewerTimezone = getTimezone();
    const viewerDateFormatter = new Intl.DateTimeFormat("en-CA", {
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

                const selectedCharacters = (participant.event_participant_characters || []).map(item => item.characters).filter(Boolean);
                const characterSummary = selectedCharacters.length ? `<div style="font-size:11px;color:#bcae8b;margin:2px 0 0 22px">${selectedCharacters.map(character => escapeHTML(character.name) + " · " + escapeHTML(CLASS_NAMES[character.class_key] || character.class_key)).join(" · ")}</div>` : "";
                participantHTML += `
                    <div class="participant">
                        ✅ ${escapeHTML(participant.player_name || "Jugador")}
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
                <button onclick="editEventCharacters(${event.id})" style="margin-top:6px;background:#51452f;color:#eee;border:1px solid #806b3f;border-radius:5px;padding:6px 10px;cursor:pointer">🧙 Mis personajes</button>`;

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


        eventsList.appendChild(
            card
        );

    });

}


// ============================================
// APUNTARSE A UN EVENTO
// ============================================

async function syncParticipantWithServer(eventId, type, characterIds = []) {
    const { data, error } = await supabaseClient.functions.invoke("discord-event", {
        body: {
            action: "web_sync_participant",
            event_id: eventId,
            type,
            character_ids: characterIds
        }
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

async function openEventResults(eventId) {
    const event = events.find(item => Number(item.id) === Number(eventId));
    if (!event || !currentUser) return;
    const isCreator = event.user_id === currentUser.id;
    const modal = document.createElement("div");
    modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100001;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box";
    modal.innerHTML = `
        <div style="background:#242424;color:#eee;width:100%;max-width:620px;max-height:90vh;overflow:auto;border:1px solid #51483e;border-radius:12px;padding:20px;box-sizing:border-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 style="margin:0">📋 Resultados</h2><button type="button" data-close style="background:#444;color:#fff;border:0;border-radius:6px;padding:7px 12px;cursor:pointer">Cerrar</button></div>
            <p style="color:#aaa;font-size:13px;margin:8px 0 16px">${escapeHTML(event.name)}</p>
            ${isCreator ? `
            <form data-result-form style="display:grid;gap:10px;background:#1b1b1b;border:1px solid #3d3d3d;border-radius:8px;padding:12px;margin-bottom:16px">
                <label style="display:grid;gap:5px;font-size:13px">Tipo de resultado<select name="type" style="padding:9px;background:#292929;color:#eee;border:1px solid #555;border-radius:5px"><option value="mission">🗺️ Misión completada</option><option value="achievement">🏆 Logro conseguido</option><option value="item">🎁 Objeto obtenido</option><option value="free">➕ Libre</option></select></label>
                <label data-character-wrap style="display:grid;gap:5px;font-size:13px"><span data-character-label>Personaje</span><input name="character" maxlength="80" required placeholder="Nombre del personaje" style="padding:9px;background:#292929;color:#eee;border:1px solid #555;border-radius:5px"></label>
                <label style="display:grid;gap:5px;font-size:13px"><span data-title-label>Nombre de la misión / logro / objeto</span><input name="title" maxlength="180" required placeholder="Nombre del resultado" style="padding:9px;background:#292929;color:#eee;border:1px solid #555;border-radius:5px"></label>
                <label data-quantity-wrap style="display:none;gap:5px;font-size:13px">Cantidad<input name="quantity" type="number" min="1" max="9999" value="1" style="padding:9px;background:#292929;color:#eee;border:1px solid #555;border-radius:5px"></label>
                <label data-description-wrap style="display:none;gap:5px;font-size:13px">Descripción adicional<textarea name="description" maxlength="500" rows="2" placeholder="Detalles del resultado libre..." style="padding:9px;background:#292929;color:#eee;border:1px solid #555;border-radius:5px"></textarea></label>
                <button type="submit" style="background:#8a7548;color:#fff;border:0;border-radius:6px;padding:10px;font-weight:bold;cursor:pointer">Guardar resultado</button>
            </form>` : ""}
            <div data-results-list style="display:grid;gap:8px"><span style="color:#999">Cargando resultados...</span></div>
        </div>`;
    document.body.appendChild(modal);
    modal.querySelector("[data-close]").onclick=()=>modal.remove();
    modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()});
    const form=modal.querySelector("[data-result-form]");
    if(form){
        const type=form.elements.type,character=form.elements.character,quantity=form.querySelector("[data-quantity-wrap]"),description=form.querySelector("[data-description-wrap]"),characterWrap=form.querySelector("[data-character-wrap]"),titleLabel=form.querySelector("[data-title-label]");
        const updateFields=()=>{quantity.style.display=type.value==="item"?"grid":"none";description.style.display=type.value==="free"?"grid":"none";characterWrap.style.display="grid";character.required=true;character.placeholder=type.value==="free"?"Nombre del usuario o personaje":"Nombre del personaje";form.querySelector("[data-character-label]").textContent=type.value==="free"?"Usuario o personaje":"Personaje";titleLabel.textContent=type.value==="mission"?"Nombre de la misión":type.value==="achievement"?"Nombre del logro":type.value==="item"?"Nombre del objeto":"Descripción de la participación"};
        type.addEventListener("change",updateFields);updateFields();
        form.addEventListener("submit",async e=>{
            e.preventDefault();const submit=form.querySelector("button[type=submit]");submit.disabled=true;submit.textContent="Guardando...";
            try{
                const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_save_result",event_id:eventId,result_type:type.value,character_name:character.value.trim(),title:form.elements.title.value.trim(),quantity:Number(form.elements.quantity.value)||1,description:form.elements.description.value.trim()}});
                if(error||data?.error)throw new Error(data?.error||error?.message||"No se pudo guardar.");
                form.reset();updateFields();await refreshResults();alert("✅ Resultado guardado.");
            }catch(error){console.error(error);alert(error.message||"No se pudo guardar el resultado.");}
            finally{submit.disabled=false;submit.textContent="Guardar resultado"}
        });
    }
    async function refreshResults(){
        const list=modal.querySelector("[data-results-list]");
        const{data,error}=await supabaseClient.from("event_results").select("*").eq("event_id",eventId).order("created_at",{ascending:true}).order("id",{ascending:true});
        if(error){list.textContent="No se pudieron cargar los resultados.";console.error(error);return}
        if(!data?.length){list.innerHTML='<div style="color:#999;padding:12px;text-align:center">Todavía no hay resultados registrados.</div>';return}
        const labels={mission:"🗺️ Misión completada",achievement:"🏆 Logro conseguido",item:"🎁 Objeto obtenido",free:"➕ Libre"};
        list.innerHTML=data.map(row=>`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;background:#1b1b1b;border:1px solid #3b3b3b;border-radius:7px;padding:10px"><div style="min-width:0"><div style="font-size:11px;color:#c5b285;margin-bottom:4px">${labels[row.result_type]||"Resultado"}</div><strong>${escapeHTML(row.character_name||"Participación libre")}</strong><div>${escapeHTML(row.title)}${row.result_type==="item"?" ×"+Number(row.quantity||1):""}</div>${row.description?`<div style="color:#aaa;font-size:12px;margin-top:4px">${escapeHTML(row.description)}</div>`:""}</div>${isCreator?`<button type="button" data-delete-result="${row.id}" style="background:#552d2d;color:#fff;border:0;border-radius:5px;padding:6px 9px;cursor:pointer">Eliminar</button>`:""}</div>`).join("");
        list.querySelectorAll("[data-delete-result]").forEach(button=>button.addEventListener("click",async()=>{if(!confirm("¿Eliminar este resultado?"))return;button.disabled=true;const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_delete_result",event_id:eventId,result_id:Number(button.dataset.deleteResult)}});if(error||data?.error){alert(data?.error||error?.message||"No se pudo eliminar.");button.disabled=false;return}await refreshResults()}));
    }
    await refreshResults();
}

const DOFUS_CLASSES=[["feca","Feca"],["osamodas","Osamodas"],["enutrof","Anutrof"],["sram","Sram"],["xelor","Xelor"],["ecaflip","Zurcarák"],["eniripsa","Aniripsa"],["iop","Yopuka"],["cra","Ocra"],["sadida","Sadida"],["sacrier","Sacrógrito"],["pandawa","Pandawa"],["rogue","Tymador"],["masqueraider","Zobal"],["foggernaut","Steamer"],["eliotrope","Selotrop"],["huppermage","Hipermago"],["ouginak","Uginak"],["forgelance","Forjalanza"]];
const CLASS_NAMES=Object.fromEntries(DOFUS_CLASSES);
function classIconUrl(classKey){const name=CLASS_NAMES[classKey];return name?"https://dofuspedia.fandom.com/wiki/Special:FilePath/"+encodeURIComponent("Ícono "+name+".png"):""}
async function loadMyCharacters(){const{data,error}=await supabaseClient.from("characters").select("id,name,class_key").eq("user_id",currentUser.id).order("name");if(error)throw error;return data||[]}
async function openCharactersManager(){if(!currentUser)return;const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100002;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box";modal.innerHTML=`<div style="background:#242424;color:#eee;width:100%;max-width:560px;max-height:90vh;overflow:auto;border:1px solid #51483e;border-radius:12px;padding:20px;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 style="margin:0">👥 Mis personajes</h2><button type="button" data-close style="background:#444;color:#fff;border:0;border-radius:6px;padding:7px 12px;cursor:pointer">Cerrar</button></div><p style="color:#aaa;font-size:13px">Registra tus personajes una sola vez. Después podrás seleccionar varios al apuntarte a una actividad.</p><form data-character-form style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:8px;margin:14px 0"><input name="name" maxlength="40" required placeholder="Nombre del personaje" style="min-width:0;padding:9px;background:#1b1b1b;color:#eee;border:1px solid #555;border-radius:5px"><select name="class" required style="min-width:0;padding:9px;background:#1b1b1b;color:#eee;border:1px solid #555;border-radius:5px">${DOFUS_CLASSES.map(([key,label])=>`<option value="${key}">${label}</option>`).join("")}</select><button type="submit" style="background:#8a7548;color:#fff;border:0;border-radius:5px;padding:8px 12px;cursor:pointer">Añadir</button></form><div data-character-list style="display:grid;gap:7px"><span style="color:#999">Cargando...</span></div></div>`;document.body.appendChild(modal);modal.querySelector("[data-close]").onclick=()=>modal.remove();modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()});const list=modal.querySelector("[data-character-list]"),form=modal.querySelector("[data-character-form]");async function refresh(){const chars=await loadMyCharacters();list.innerHTML=chars.length?chars.map(ch=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#1b1b1b;border:1px solid #3b3b3b;border-radius:7px;padding:9px 11px"><div><img src="${classIconUrl(ch.class_key)}" alt="" onerror="this.style.display='none'" style="width:30px;height:30px;object-fit:contain"><div><strong>${escapeHTML(ch.name)}</strong><div style="font-size:11px;color:#bcae8b">${escapeHTML(CLASS_NAMES[ch.class_key]||ch.class_key)}</div></div></div><button type="button" data-remove="${ch.id}" style="background:#552d2d;color:#fff;border:0;border-radius:5px;padding:6px 9px;cursor:pointer">Eliminar</button></div>`).join(""):'<div style="color:#999;text-align:center;padding:14px">Todavía no has registrado personajes.</div>';list.querySelectorAll("[data-remove]").forEach(btn=>btn.onclick=async()=>{if(!confirm("¿Eliminar este personaje? También se quitará de las inscripciones donde estuviera seleccionado."))return;btn.disabled=true;const{error}=await supabaseClient.from("characters").delete().eq("id",Number(btn.dataset.remove)).eq("user_id",currentUser.id);if(error){alert(error.message);btn.disabled=false;return}await refresh();await loadParticipants();renderEvents()})}form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button");button.disabled=true;try{const{error}=await supabaseClient.from("characters").insert({user_id:currentUser.id,name:form.elements.name.value.trim(),class_key:form.elements.class.value});if(error)throw error;form.reset();await refresh()}catch(error){alert(error.code==="23505"?"Ya tienes un personaje con ese nombre.":error.message||"No se pudo guardar.")}finally{button.disabled=false}});await refresh()}
function openEventCharacterPicker(characters,selectedIds=[]){return new Promise(resolve=>{const selectedSet=new Set(selectedIds.map(Number));const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100003;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box";modal.innerHTML=`<div style="background:#242424;color:#eee;width:100%;max-width:480px;max-height:85vh;overflow:auto;border:1px solid #51483e;border-radius:12px;padding:18px;box-sizing:border-box"><h2 style="margin:0 0 6px">🧙 Elige tus personajes</h2><p style="font-size:13px;color:#aaa;margin:0 0 12px">Puedes seleccionar varios. No es obligatorio elegirlos todos.</p><div data-options style="display:grid;gap:7px">${characters.map(ch=>`<label style="display:flex;align-items:center;gap:9px;background:#1b1b1b;border:1px solid #3b3b3b;border-radius:6px;padding:9px"><input type="checkbox" value="${ch.id}" ${selectedSet.has(Number(ch.id))?"checked":""}><img src="${classIconUrl(ch.class_key)}" alt="" onerror="this.style.display='none'" style="width:30px;height:30px;object-fit:contain"><span><strong>${escapeHTML(ch.name)}</strong><small style="display:block;color:#bcae8b">${escapeHTML(CLASS_NAMES[ch.class_key]||ch.class_key)}</small></span></label>`).join("")}</div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button type="button" data-cancel style="background:#444;color:#fff;border:0;border-radius:5px;padding:8px 12px">Cancelar</button><button type="button" data-save style="background:#8a7548;color:#fff;border:0;border-radius:5px;padding:8px 12px">Confirmar</button></div></div>`;document.body.appendChild(modal);const finish=value=>{modal.remove();resolve(value)};modal.querySelector("[data-cancel]").onclick=()=>finish(null);modal.addEventListener("click",e=>{if(e.target===modal)finish(null)});modal.querySelector("[data-save]").onclick=()=>finish([...modal.querySelectorAll("input:checked")].map(x=>Number(x.value)))})}
async function saveEventCharacters(eventId,ids){const{data,error}=await supabaseClient.functions.invoke("discord-event",{body:{action:"web_sync_participant",event_id:eventId,type:"join",character_ids:ids}});if(error||!data?.success)throw new Error(data?.error||error?.message||"No se pudieron guardar los personajes.");if(data.discord_sync_error)console.warn("Discord no pudo actualizar la composición:",data.discord_sync_error);await loadParticipants();renderEvents()}
async function editEventCharacters(eventId){const chars=await loadMyCharacters();if(!chars.length){alert("Primero registra tus personajes con el botón «Mis personajes».");return}const{data:current,error}=await supabaseClient.from("event_participant_characters").select("character_id").eq("event_id",eventId).eq("user_id",currentUser.id);if(error)throw error;const selected=await openEventCharacterPicker(chars,(current||[]).map(x=>x.character_id));if(selected===null)return;await saveEventCharacters(eventId,selected)}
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
        let characterIds=[];
        const myCharacters=await loadMyCharacters();
        if(myCharacters.length){const selected=await openEventCharacterPicker(myCharacters);if(selected===null)return;characterIds=selected;}
        await syncParticipantWithServer(eventId, "join", characterIds);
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
                    const newParticipant = {
                        event_id: data.id,
                        user_id: currentUser.id,
                        player_name: currentProfile?.player_name || null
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
                        if (discordError) {
                            console.error("⚠️ Error publicando en Discord:", discordError);
                        } else {
                            console.log("📢 Discord respondió:", discordData);
                        }
                    } catch (discordError) {
                        console.error("⚠️ Error enviando a Discord:", discordError);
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
    initApp();
});
