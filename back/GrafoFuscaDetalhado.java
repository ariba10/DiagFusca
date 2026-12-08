package back;

import java.util.*;

public class GrafoFuscaDetalhado {
    private Map<PecaFusca, List<PecaFusca>> adjacencias = new LinkedHashMap<>();

    public void adicionarPeca(PecaFusca peca) {
        adjacencias.putIfAbsent(peca, new ArrayList<>());
    }

    public void conectar(PecaFusca origem, PecaFusca destino) {
        if (adjacencias.containsKey(origem) && adjacencias.containsKey(destino)) {
            adjacencias.get(origem).add(destino);
        }
    }

    // Executa a varredura em largura (BFS) com parada crítica imediata em caso de falha
    public boolean verificarSistema(PecaFusca pecaInicial) {
        if (!adjacencias.containsKey(pecaInicial)) {
            System.out.println("A peça inicial não pertence a este grafo.");
            return false;
        }

        Set<PecaFusca> visitadas = new HashSet<>();
        Queue<PecaFusca> fila = new LinkedList<>();

        fila.add(pecaInicial);
        visitadas.add(pecaInicial);

        System.out.println("==================================================================");
        System.out.println("      DIAGNÓSTICO GERAL DE SISTEMA - FUSCA 1980 (GRAFO)          ");
        System.out.println("==================================================================\n");

        int contador = 1;

        while (visitadas.size() < adjacencias.size()) {
            if (fila.isEmpty()) {
                PecaFusca desconectada = adjacencias.keySet().stream()
                    .filter(peca -> !visitadas.contains(peca))
                    .findFirst()
                    .get();
                System.out.println("[AVISO] Componente desconectado do ponto inicial; incluindo na varredura.");
                visitadas.add(desconectada);
                fila.add(desconectada);
            }

            PecaFusca atual = fila.poll();

            System.out.printf("[%02d] Sistema: %-22s | Peça: %-32s -> ", 
                contador++, 
                atual.sistema, 
                atual.nome
            );

            // REGRA DE OURO: Se o boolean for false, barra o processo na hora!
            if (!atual.funcionando) {
                System.out.println("[ ❌ FALHA CRÍTICA DETECTADA ]");
                System.out.println("\n------------------------------------------------------------------");
                System.out.println("⚠️  INTERRUPÇÃO IMEDIATA: O componente '" + atual.nome + "' falhou.");
                System.out.println("🛑 A verificação foi abortada para evitar danos maiores ao veículo.");
                System.out.println("------------------------------------------------------------------");
                return false;
            }

            System.out.println("[ ✔️ OK ]");

            // Adiciona as próximas dependências na fila de checagem
            for (PecaFusca proxima : adjacencias.get(atual)) {
                if (!visitadas.contains(proxima)) {
                    visitadas.add(proxima);
                    fila.add(proxima);
                }
            }
        }

        System.out.println("\n------------------------------------------------------------------");
        System.out.println("🎉 SUCESSO ABSOLUTO! Todas as " + visitadas.size() + " peças verificadas estão 100% operacionais!");
        System.out.println("------------------------------------------------------------------\n");
        return true;
    }
}