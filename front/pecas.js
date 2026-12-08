(() => {
  window.FUSCA_STORAGE.ready.then(() => {
    const { rawParts, links, categories, descriptions } = window.FUSCA_DATA;
    const parts = rawParts.map(([id, name, system], index) => ({ id, name, system, number: index + 1 }));
    const partsById = new Map(parts.map(part => [part.id, part]));
    const list = document.getElementById("partList");
    const search = document.getElementById("partSearch");
    const categoryFilter = document.getElementById("categoryFilter");
    const partStatus = document.getElementById("partStatus");
    const partNote = document.getElementById("partNote");
    const partReference = document.getElementById("partReference");
    const partQuantity = document.getElementById("partQuantity");
    const partUnitCost = document.getElementById("partUnitCost");
    const partInventoryNote = document.getElementById("partInventoryNote");
    const savePart = document.getElementById("savePart");
    const saveFeedback = document.getElementById("saveFeedback");
    let selectedId = null;

    const requestedId = new URLSearchParams(window.location.search).get("part");
    selectedId = requestedId && partsById.has(requestedId) ? requestedId : parts[0].id;

    const allOption = document.createElement("option");
    allOption.value = "";
    allOption.textContent = "TODOS OS SETORES";
    categoryFilter.appendChild(allOption);
    categories.forEach(category => {
      const option = document.createElement("option");
      option.value = category.id;
      option.textContent = category.label;
      categoryFilter.appendChild(option);
    });

    function getVisibleParts() {
      const query = search.value.trim().toLocaleLowerCase("pt-BR");
      const selectedCategory = categories.find(category => category.id === categoryFilter.value);
      return parts.filter(part => {
        const matchesCategory = !selectedCategory || selectedCategory.systems.includes(part.system);
        const matchesQuery = !query || `${part.name} ${part.system}`.toLocaleLowerCase("pt-BR").includes(query);
        return matchesCategory && matchesQuery;
      });
    }

    function statusLabel(status) {
      return { operational: "operacional", inspection: "precisa verificar", failed: "falha observada" }[status];
    }

    function renderList() {
      const visibleParts = getVisibleParts();
      const stockValue = parts.reduce((total, part) => {
        const detail = window.FUSCA_STORAGE.getPart(part.id);
        const value = Number(detail.quantity || 0) * Number(detail.unitCost || 0);
        return total + (Number.isFinite(value) ? value : 0);
      }, 0);
      document.getElementById("stockValue").textContent =
        `R$ ${stockValue.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      list.replaceChildren();
      document.getElementById("listCount").textContent = String(visibleParts.length).padStart(2, "0");
      const failed = visibleParts.filter(part => window.FUSCA_STORAGE.getPart(part.id).status === "failed").length;
      const inspection = visibleParts.filter(part => window.FUSCA_STORAGE.getPart(part.id).status === "inspection").length;
      document.getElementById("catalogSummary").textContent =
        `${visibleParts.length} ${visibleParts.length === 1 ? "PEÇA" : "PEÇAS"} • ${inspection} VERIFICAR • ${failed} FALHA`;

      if (selectedId && !visibleParts.some(part => part.id === selectedId)) selectedId = null;
      if (!selectedId && visibleParts.length) selectedId = visibleParts[0].id;
      if (!visibleParts.length) {
        const empty = document.createElement("div");
        empty.className = "empty-list";
        empty.textContent = "Nenhuma peça encontrada com esses filtros.";
        list.appendChild(empty);
      }

      visibleParts.forEach(part => {
        const status = window.FUSCA_STORAGE.getPart(part.id).status;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "part-card";
        card.setAttribute("aria-current", String(part.id === selectedId));
        card.setAttribute("aria-label", `${part.number}. ${part.name}, ${part.system}, ${statusLabel(status)}`);
        card.addEventListener("click", () => {
          selectedId = part.id;
          saveFeedback.textContent = "";
          renderList();
        });

        const number = document.createElement("span");
        number.className = "part-card-number";
        number.textContent = String(part.number).padStart(2, "0");
        const labels = document.createElement("span");
        const name = document.createElement("span");
        name.className = "part-card-name";
        name.textContent = part.name;
        const system = document.createElement("span");
        system.className = "part-card-system";
        system.textContent = part.system.toUpperCase();
        labels.append(name, system);
        const dot = document.createElement("span");
        dot.className = `part-status-dot${status === "failed" ? " off" : status === "inspection" ? " inspection" : ""}`;
        dot.setAttribute("aria-hidden", "true");
        card.append(number, labels, dot);
        list.appendChild(card);
      });

      renderDetail();
    }

    function renderDetail() {
      const part = partsById.get(selectedId);
      const detail = window.FUSCA_STORAGE.getPart(selectedId);
      const relatedList = document.getElementById("relatedList");
      relatedList.replaceChildren();
      [partStatus, partNote, partReference, partQuantity, partUnitCost, partInventoryNote, savePart]
        .forEach(control => { control.disabled = !part; });
      document.getElementById("detailName").textContent = part ? part.name : "Nenhuma peça encontrada";
      document.getElementById("detailSystem").textContent = part ? `SISTEMA / ${part.system.toUpperCase()}` : "";
      document.getElementById("detailNumber").textContent = part ? String(part.number).padStart(2, "0") : "--";
      document.getElementById("detailDescription").textContent = part
        ? descriptions[part.id] || "Componente integrante do sistema indicado."
        : "Ajuste os filtros para encontrar um componente.";

      const status = document.getElementById("detailStatus");
      status.textContent = part ? `● ${statusLabel(detail.status).toUpperCase()}` : "● SEM SELEÇÃO";
      status.classList.toggle("off", Boolean(part && detail.status === "failed"));
      status.classList.toggle("inspection", Boolean(part && detail.status === "inspection"));
      partStatus.value = detail.status;
      partNote.value = detail.note;
      partReference.value = detail.reference;
      partQuantity.value = detail.quantity;
      partUnitCost.value = detail.unitCost;
      partInventoryNote.value = detail.inventoryNote;
      const quantity = Number(detail.quantity || 0);
      const cost = Number(detail.unitCost || 0);
      document.getElementById("inventoryTotal").textContent =
        `R$ ${(Number.isFinite(quantity * cost) ? quantity * cost : 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      document.getElementById("diagramLink").href = part
        ? `indexv3.html?part=${encodeURIComponent(part.id)}`
        : "indexv3.html";

      if (!part) return;
      const relatedIds = [...new Set(links.flatMap(([from, to]) => {
        if (from === part.id) return [to];
        if (to === part.id) return [from];
        return [];
      }))];
      if (!relatedIds.length) {
        const empty = document.createElement("span");
        empty.className = "related-empty";
        empty.textContent = "Sem conexões cadastradas.";
        relatedList.appendChild(empty);
        return;
      }
      relatedIds.forEach(id => {
        const relatedPart = partsById.get(id);
        if (!relatedPart) return;
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "related-chip";
        chip.textContent = relatedPart.name;
        chip.addEventListener("click", () => {
          const category = categories.find(item => item.systems.includes(relatedPart.system));
          categoryFilter.value = category ? category.id : "";
          search.value = "";
          selectedId = relatedPart.id;
          renderList();
        });
        relatedList.appendChild(chip);
      });
    }

    search.addEventListener("input", renderList);
    categoryFilter.addEventListener("change", renderList);
    [partStatus, partNote, partReference, partQuantity, partUnitCost, partInventoryNote].forEach(control => {
      control.addEventListener("input", () => {
        const quantity = Number(partQuantity.value || 0);
        const cost = Number(partUnitCost.value || 0);
        document.getElementById("inventoryTotal").textContent =
          `R$ ${(Number.isFinite(quantity * cost) ? quantity * cost : 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      });
    });

    savePart.addEventListener("click", async () => {
      if (!selectedId) return;
      const quantity = partQuantity.value.trim();
      const unitCost = partUnitCost.value.trim();
      if ((quantity && (!Number.isInteger(Number(quantity)) || Number(quantity) < 0)) ||
          (unitCost && (!Number.isFinite(Number(unitCost)) || Number(unitCost) < 0))) {
        saveFeedback.textContent = "Confira quantidade e custo; use valores não negativos.";
        saveFeedback.classList.add("error");
        return;
      }
      savePart.disabled = true;
      saveFeedback.classList.remove("error");
      const saved = await window.FUSCA_STORAGE.updatePart(selectedId, {
        status: partStatus.value,
        note: partNote.value.trim(),
        reference: partReference.value.trim(),
        quantity,
        unitCost,
        inventoryNote: partInventoryNote.value.trim()
      });
      savePart.disabled = false;
      saveFeedback.textContent = saved
        ? "Ficha salva. Consulte o indicador de armazenamento para ver a sincronização."
        : "Não foi possível salvar. Verifique o armazenamento do navegador.";
      saveFeedback.classList.toggle("error", !saved);
      renderList();
    });

    renderList();
  });
})();
