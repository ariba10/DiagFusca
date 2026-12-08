(() => {
  window.FUSCA_STORAGE.ready.then(() => {
    const { rawParts, symptoms } = window.FUSCA_DATA;
    const parts = new Map(rawParts.map(([id, name, system]) => [id, { name, system }]));
    const select = document.getElementById("symptomSelect");
    const result = document.getElementById("diagnosticResult");
    const severityLabels = { normal: "TRIAGEM INICIAL", urgent: "ATENÇÃO • EVITE USO", critical: "CRÍTICO • NÃO CONDUZA" };
    const safetyNotes = {
      normal: "Use estas observações apenas para comunicar melhor o sintoma. Não substituem uma inspeção.",
      urgent: "Se o comportamento do veículo estiver comprometido, pare em local seguro e não continue rodando.",
      critical: "Priorize a segurança: mantenha o veículo parado e procure assistência profissional ou reboque."
    };
    symptoms.forEach(symptom => {
      const option = document.createElement("option");
      option.value = symptom.id;
      option.textContent = symptom.title;
      select.appendChild(option);
    });

    function render() {
      const symptom = symptoms.find(item => item.id === select.value) || symptoms[0];
      result.replaceChildren();

      const main = document.createElement("div");
      main.className = "result-main";
      const title = document.createElement("h2");
      title.textContent = symptom.title;
      const severity = document.createElement("div");
      severity.className = `severity ${symptom.severity}`;
      severity.textContent = severityLabels[symptom.severity];
      const safety = document.createElement("p");
      safety.className = `safety-note ${symptom.severity}`;
      safety.textContent = safetyNotes[symptom.severity];
      const checks = document.createElement("ol");
      checks.className = "check-list";
      symptom.checks.forEach(text => {
        const item = document.createElement("li");
        item.textContent = text;
        checks.appendChild(item);
      });
      main.append(title, severity, safety, checks);

      const partsPanel = document.createElement("aside");
      partsPanel.className = "result-parts";
      const heading = document.createElement("h3");
      heading.textContent = "PEÇAS RELACIONADAS";
      const list = document.createElement("div");
      list.className = "related-parts";
      symptom.parts.forEach(id => {
        const part = parts.get(id);
        if (!part) return;
        const status = window.FUSCA_STORAGE.getPart(id).status;
        const link = document.createElement("a");
        link.className = "related-part";
        link.href = `pecas.html?part=${encodeURIComponent(id)}`;
        const name = document.createElement("span");
        name.textContent = part.name;
        const state = document.createElement("small");
        state.className = status === "failed" ? "failed" : status === "inspection" ? "inspection" : "";
        state.textContent = `${part.system.toUpperCase()} • ${{ operational: "OK", inspection: "VERIFICAR", failed: "FALHA" }[status]}`;
        link.append(name, state);
        list.appendChild(link);
      });
      partsPanel.append(heading, list);
      result.append(main, partsPanel);
    }

    select.addEventListener("change", render);
    render();
  });
})();
