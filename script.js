// UV CONNECT — conexión y funciones de la biblioteca
// La clave publishable está diseñada para uso en el navegador.
// Nunca coloques aquí una clave secret o service_role.

const SUPABASE_URL = "https://fctiwkttgrkduemojraw.supabase.co";
const SUPABASE_KEY = "sb_publishable_TMULb6riuzhonEpR4aNhMg_tNn0y_TB";
const BUCKET_NAME = "recursos";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const careerNames = {
    sistemas: "Ingeniería en Sistemas",
    administracion: "Administración",
    derecho: "Derecho"
};

const searchInput = document.getElementById("searchInput");
const careerFilter = document.getElementById("careerFilter");
const resourceGrid = document.getElementById("resourceGrid");
const noResults = document.getElementById("noResults");
const libraryStatus = document.getElementById("libraryStatus");
const resourceForm = document.getElementById("resourceForm");
const resourceFile = document.getElementById("resourceFile");
const publishMessage = document.getElementById("publishMessage");
const publishButton = document.getElementById("publishButton");

let supabaseClient = null;
let resources = [];

function setLibraryStatus(message, isError = false) {
    libraryStatus.textContent = message;
    libraryStatus.classList.toggle("error", isError);
}

function setPublishMessage(message, isError = false) {
    publishMessage.textContent = message;
    publishMessage.classList.toggle("error", isError);
}

function createResourceCard(resource) {
    const card = document.createElement("article");
    card.className = "resource-card";
    card.dataset.career = resource.career || "";

    const type = document.createElement("span");
    type.className = "resource-type";
    type.textContent = resource.type || "RECURSO";

    const title = document.createElement("h3");
    title.textContent = resource.title || "Recurso sin título";

    const description = document.createElement("p");
    description.textContent = resource.description || "Sin descripción.";

    const career = document.createElement("small");
    career.textContent = careerNames[resource.career] || resource.career || "Carrera no especificada";

    const footer = document.createElement("div");
    footer.className = "resource-card-footer";

    const date = document.createElement("span");
    date.className = "resource-date";
    if (resource.created_at) {
        const parsedDate = new Date(resource.created_at);
        if (!Number.isNaN(parsedDate.getTime())) {
            date.textContent = parsedDate.toLocaleDateString("es-MX", {
                year: "numeric", month: "short", day: "numeric"
            });
        }
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "resource-button";

    if (resource.file_url) {
        button.textContent = "Consultar recurso ↗";
        button.addEventListener("click", () => {
            window.open(resource.file_url, "_blank", "noopener,noreferrer");
        });
    } else {
        button.textContent = "Sin archivo adjunto";
        button.disabled = true;
        button.classList.add("is-disabled");
    }

    footer.append(date, button);
    card.append(type, title, description, career, footer);
    return card;
}

function renderResources() {
    const query = searchInput.value.trim().toLocaleLowerCase("es");
    const selectedCareer = careerFilter.value;

    const filtered = resources.filter((resource) => {
        const text = [
            resource.title, resource.type, resource.description,
            careerNames[resource.career] || resource.career
        ].join(" ").toLocaleLowerCase("es");

        const matchesText = text.includes(query);
        const matchesCareer = selectedCareer === "all" || resource.career === selectedCareer;
        return matchesText && matchesCareer;
    });

    resourceGrid.replaceChildren(...filtered.map(createResourceCard));
    noResults.hidden = filtered.length !== 0;
    if (resources.length === 0) {
        noResults.hidden = false;
        noResults.textContent = "Todavía no hay recursos publicados. ¡Puedes compartir el primero!";
    } else {
        noResults.textContent = "No hay recursos que coincidan con tu búsqueda. Prueba con otro término o filtro.";
    }
}

async function loadResources() {
    if (!supabaseClient) return;
    setLibraryStatus("Cargando recursos…");

    const { data, error } = await supabaseClient
        .from("recursos")
        .select("id, title, type, career, description, file_url, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Error al cargar recursos:", error);
        setLibraryStatus("No se pudo cargar la biblioteca. Actualiza la página o inténtalo más tarde.", true);
        noResults.hidden = false;
        return;
    }

    resources = data || [];
    setLibraryStatus(`${resources.length} recurso${resources.length === 1 ? "" : "s"} disponible${resources.length === 1 ? "" : "s"}.`);
    renderResources();
}

function getSafeFileName(originalName) {
    const extension = originalName.includes(".") ? originalName.split(".").pop().toLowerCase() : "";
    const safeExtension = extension.replace(/[^a-z0-9]/g, "");
    const randomPart = window.crypto && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return safeExtension ? `${randomPart}.${safeExtension}` : randomPart;
}

function validateFile(file) {
    if (!file) return null;

    const allowedExtensions = ["pdf", "doc", "docx", "ppt", "pptx"];
    const extension = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";

    if (!allowedExtensions.includes(extension)) {
        return "Formato no permitido. Adjunta un PDF, DOC, DOCX, PPT o PPTX.";
    }
    if (file.size > MAX_FILE_SIZE) {
        return "El archivo supera el límite de 10 MB.";
    }
    return null;
}

async function publishResource(event) {
    event.preventDefault();
    if (!supabaseClient) {
        setPublishMessage("No se pudo conectar con el servicio. Recarga la página.", true);
        return;
    }

    const resource = {
        title: document.getElementById("resourceTitle").value.trim(),
        type: document.getElementById("resourceType").value,
        career: document.getElementById("resourceCareer").value,
        description: document.getElementById("resourceDescription").value.trim()
    };
    const file = resourceFile.files[0] || null;
    const fileError = validateFile(file);

    if (fileError) {
        setPublishMessage(fileError, true);
        return;
    }

    publishButton.disabled = true;
    publishButton.textContent = "Publicando…";
    setPublishMessage("Guardando tu recurso…");

    let fileUrl = null;

    try {
        if (file) {
            const filePath = getSafeFileName(file.name);
            const { data: uploadData, error: uploadError } = await supabaseClient
                .storage
                .from(BUCKET_NAME)
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type || undefined
                });

            if (uploadError) throw new Error(`No se pudo subir el archivo: ${uploadError.message}`);

            const { data: publicUrlData } = supabaseClient
                .storage
                .from(BUCKET_NAME)
                .getPublicUrl(uploadData.path);

            fileUrl = publicUrlData.publicUrl;
        }

        const { data, error } = await supabaseClient
            .from("recursos")
            .insert([{ ...resource, file_url: fileUrl }])
            .select("id, title, type, career, description, file_url, created_at")
            .single();

        if (error) throw new Error(`No se pudo guardar el recurso: ${error.message}`);

        resources.unshift(data);
        searchInput.value = "";
        careerFilter.value = "all";
        renderResources();
        resourceForm.reset();
        setPublishMessage("¡Recurso publicado correctamente! Ya aparece en la biblioteca.");
        setLibraryStatus(`${resources.length} recurso${resources.length === 1 ? "" : "s"} disponible${resources.length === 1 ? "" : "s"}.`);
    } catch (error) {
        console.error("Error al publicar recurso:", error);
        setPublishMessage(error.message || "Ocurrió un error al publicar. Inténtalo nuevamente.", true);
    } finally {
        publishButton.disabled = false;
        publishButton.textContent = "Publicar recurso";
    }
}

function setupNavigation() {
    const menuToggle = document.getElementById("menuToggle");
    const nav = document.getElementById("mainNav");

    menuToggle.addEventListener("click", () => {
        const isOpen = nav.classList.toggle("is-open");
        menuToggle.setAttribute("aria-expanded", String(isOpen));
        menuToggle.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
    });

    nav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            nav.classList.remove("is-open");
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Abrir menú");
        });
    });
}

function init() {
    setupNavigation();
    searchInput.addEventListener("input", renderResources);
    careerFilter.addEventListener("change", renderResources);
    resourceForm.addEventListener("submit", publishResource);

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        setLibraryStatus("No se pudo cargar la conexión con Supabase. Revisa tu conexión a internet.", true);
        return;
    }

    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    loadResources();
}

init();
