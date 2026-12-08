(() => {
  window.FUSCA_STORAGE.ready.then(() => {
    const { rawParts } = window.FUSCA_DATA;
    const partNames = new Map(rawParts.map(([id, name]) => [id, name]));
    const reminderPart = document.getElementById("reminderPart");
    const currentOdometer = document.getElementById("currentOdometer");
    const serviceOdometer = document.getElementById("serviceOdometer");
    const reminderOdometer = document.getElementById("reminderOdometer");
    const serviceDate = document.getElementById("serviceDate");
    const reminderList = document.getElementById("reminderList");
    const serviceList = document.getElementById("serviceList");
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    rawParts.forEach(([id, name]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = name;
      reminderPart.appendChild(option);
    });
    currentOdometer.value = window.FUSCA_STORAGE.getCurrentOdometer();
    serviceOdometer.value = currentOdometer.value;
    serviceDate.value = today;

    function showFeedback(id, message, error) {
      const element = document.getElementById(id);
      element.textContent = message;
      element.classList.toggle("error", Boolean(error));
    }

    function emptyRecord(list, message) {
      const empty = document.createElement("p");
      empty.className = "record-empty";
      empty.textContent = message;
      list.appendChild(empty);
    }

    function makeRecord(titleText, stateText, metaText, className) {
      const card = document.createElement("article");
      card.className = `record${className ? ` ${className}` : ""}`;
      const top = document.createElement("div");
      top.className = "record-top";
      const title = document.createElement("div");
      title.className = "record-title";
      title.textContent = titleText;
      const state = document.createElement("span");
      state.className = "record-state";
      state.textContent = stateText;
      top.append(title, state);
      const meta = document.createElement("p");
      meta.className = "record-meta";
      meta.textContent = metaText;
      card.append(top, meta);
      return card;
    }

    function formatDate(value) {
      if (!value) return "";
      const date = new Date(`${value}T00:00:00`);
      return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
    }

    function renderReminders() {
      const reminders = window.FUSCA_STORAGE.getReminders().sort((a, b) =>
        (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31")
      );
      reminderList.replaceChildren();
      document.getElementById("reminderCount").textContent = String(reminders.length);
      if (!reminders.length) {
        emptyRecord(reminderList, "Nenhum lembrete cadastrado.");
        return;
      }

      const currentKm = Number(currentOdometer.value || 0);
      reminders.forEach(reminder => {
        const dateDue = Boolean(reminder.dueDate && reminder.dueDate <= today);
        const kmDue = Boolean(reminder.dueOdometer && currentKm > 0 && currentKm >= Number(reminder.dueOdometer));
        const isDue = dateDue || kmDue;
        const meta = [
          reminder.partId && partNames.has(reminder.partId) ? `Peça: ${partNames.get(reminder.partId)}` : "Geral",
          reminder.dueDate ? `Data: ${formatDate(reminder.dueDate)}` : "",
          reminder.dueOdometer ? `Odômetro: ${Number(reminder.dueOdometer).toLocaleString("pt-BR")} km` : ""
        ].filter(Boolean).join(" • ");
        const card = makeRecord(
          reminder.title,
          reminder.done ? "CONCLUÍDO" : isDue ? "PRAZO ATINGIDO" : "PENDENTE",
          meta,
          reminder.done ? "is-done" : isDue ? "is-due" : (reminder.dueDate || reminder.dueOdometer) ? "is-upcoming" : ""
        );
        const actions = document.createElement("div");
        actions.className = "record-actions";
        if (!reminder.done) {
          const done = document.createElement("button");
          done.type = "button";
          done.textContent = "MARCAR CONCLUÍDO";
          done.addEventListener("click", async () => {
            await window.FUSCA_STORAGE.updateReminder(reminder.id, { done: true });
            renderReminders();
          });
          actions.appendChild(done);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "REMOVER";
        remove.addEventListener("click", async () => {
          await window.FUSCA_STORAGE.deleteReminder(reminder.id);
          renderReminders();
        });
        actions.appendChild(remove);
        card.appendChild(actions);
        reminderList.appendChild(card);
      });
    }

    function renderServices() {
      const services = window.FUSCA_STORAGE.getServices().sort((a, b) =>
        b.date.localeCompare(a.date) || Number(b.odometer || 0) - Number(a.odometer || 0)
      );
      serviceList.replaceChildren();
      document.getElementById("serviceCount").textContent = String(services.length);
      if (!services.length) {
        emptyRecord(serviceList, "Nenhum serviço registrado.");
        return;
      }
      services.forEach(service => {
        const meta = [formatDate(service.date), service.odometer ? `${Number(service.odometer).toLocaleString("pt-BR")} km` : ""]
          .filter(Boolean).join(" • ");
        const card = makeRecord(service.description, "REALIZADO", meta);
        const actions = document.createElement("div");
        actions.className = "record-actions";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "REMOVER REGISTRO";
        remove.addEventListener("click", async () => {
          await window.FUSCA_STORAGE.deleteService(service.id);
          renderServices();
        });
        actions.appendChild(remove);
        card.appendChild(actions);
        serviceList.appendChild(card);
      });
    }

    document.getElementById("odometerForm").addEventListener("submit", async event => {
      event.preventDefault();
      const value = currentOdometer.value.trim();
      const saved = await window.FUSCA_STORAGE.setCurrentOdometer(value);
      showFeedback("odometerFeedback", saved ? "Quilometragem salva." : "Não foi possível salvar.", !saved);
      if (saved) {
        serviceOdometer.value = value;
        renderReminders();
      }
    });

    document.getElementById("serviceForm").addEventListener("submit", async event => {
      event.preventDefault();
      const formElement = event.currentTarget;
      const form = new FormData(formElement);
      const saved = await window.FUSCA_STORAGE.addService({
        date: String(form.get("date") || ""),
        odometer: String(form.get("odometer") || "").trim(),
        description: String(form.get("description") || "").trim()
      });
      showFeedback("serviceFeedback", saved ? "Serviço adicionado ao histórico." : "Não foi possível salvar o serviço.", !saved);
      if (saved) {
        formElement.reset();
        serviceDate.value = today;
        serviceOdometer.value = currentOdometer.value;
        renderServices();
      }
    });

    document.getElementById("reminderForm").addEventListener("submit", async event => {
      event.preventDefault();
      const formElement = event.currentTarget;
      const form = new FormData(formElement);
      const saved = await window.FUSCA_STORAGE.addReminder({
        title: String(form.get("title") || "").trim(),
        partId: String(form.get("partId") || ""),
        dueDate: String(form.get("dueDate") || ""),
        dueOdometer: String(form.get("dueOdometer") || "").trim()
      });
      showFeedback("reminderFeedback", saved ? "Lembrete criado." : "Não foi possível salvar o lembrete.", !saved);
      if (saved) {
        formElement.reset();
        renderReminders();
      }
    });

    currentOdometer.addEventListener("input", renderReminders);
    renderReminders();
    renderServices();
  });
})();
