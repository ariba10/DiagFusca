package back;

public class VerificadorFusca1980Extremo {
    public static void main(String[] args) {
        GrafoFuscaDetalhado fusca = new GrafoFuscaDetalhado();

        // ==========================================
        // 1. INSTANCIAÇÃO DE TODAS AS PEÇAS
        // ==========================================
        
        // Elétrica e Ignição
        PecaFusca bateria = new PecaFusca("Bateria 12V 45Ah", "Elétrica", true);
        PecaFusca chaveIgnicao = new PecaFusca("Comutador / Chave de Ignição", "Elétrica", true);
        PecaFusca caixaFusiveis = new PecaFusca("Caixa de Fusíveis Torpedo", "Elétrica", true);
        PecaFusca motorArranque = new PecaFusca("Motor de Arranque (Bendix)", "Elétrica", true);
        PecaFusca bobina = new PecaFusca("Bobina de Ignição Asfáltica", "Ignição", true);
        PecaFusca platinado = new PecaFusca("Platinado e Condensador", "Ignição", true);
        PecaFusca distribuidor = new PecaFusca("Distribuidor Bosch", "Ignição", true);
        PecaFusca cabosVelas = new PecaFusca("Jogo de Cabos de Vela", "Ignição", true);
        PecaFusca velas = new PecaFusca("4 Velas de Ignição W8AC", "Ignição", true);
        PecaFusca alternador = new PecaFusca("Alternador 55A c/ Retificador", "Elétrica", true);
        PecaFusca farois = new PecaFusca("Faróis Dianteiros e Lanternas", "Iluminação", true);
        PecaFusca limpador = new PecaFusca("Motor do Limpador de Para-brisa", "Conforto", true);
        PecaFusca buzina = new PecaFusca("Buzina e Cornetas", "Segurança", true);

        // Alimentação
        PecaFusca tanque = new PecaFusca("Tanque de Combustível 41L", "Alimentação", true);
        PecaFusca filtroGasolina = new PecaFusca("Filtro de Combustível de Linha", "Alimentação", true);
        PecaFusca bombaGasolina = new PecaFusca("Bomba de Combustível Mecânica", "Alimentação", true);
        PecaFusca carburador = new PecaFusca("Carburador Solex H 30 PIC", "Alimentação", true);
        PecaFusca filtroAr = new PecaFusca("Filtro de Ar Baixo Volume", "Alimentação", true);

        // Motor Boxer (Arrefecimento a Ar)
        PecaFusca blocoMotor = new PecaFusca("Bloco Motor Boxer 1600", "Motor", true);
        PecaFusca pistoesCilindros = new PecaFusca("Pistões, Anéis e camisas", "Motor", true);
        PecaFusca cabecotes = new PecaFusca("Cabeçotes de Admissão/Escape", "Motor", true);
        PecaFusca bombaOleo = new PecaFusca("Bomba de Óleo Engrenagens", "Lubrificação", true);
        PecaFusca radiadorOleo = new PecaFusca("Radiador de Óleo Interno", "Arrefecimento", true);
        PecaFusca correiaVentoinha = new PecaFusca("Correia da Ventoinha", "Arrefecimento", true);
        PecaFusca ventoinha = new PecaFusca("Turbina / Ventoinha do Motor", "Arrefecimento", true);
        PecaFusca escapamento = new PecaFusca("Escapamento e Jotas", "Exaustão", true);

        // Transmissão
        PecaFusca caboEmbreagem = new PecaFusca("Cabo de Embreagem", "Transmissão", true);
        PecaFusca embreagem = new PecaFusca("Kit Embreagem (Platô/Disco)", "Transmissão", true);
        PecaFusca cambio = new PecaFusca("Câmbio Manual 4 Marchas", "Transmissão", true);
        PecaFusca semieixos = new PecaFusca("Semieixos e Tulipas", "Transmissão", true);

        // Direção, Suspensão e Freios
        PecaFusca caixaDirecao = new PecaFusca("Caixa de Direção Mecânica", "Direção", true);
        PecaFusca pivosDirecao = new PecaFusca("Pivôs e Barras de Direção", "Direção", true);
        PecaFusca suspensaoDianteira = new PecaFusca("Suspensão (Feixes de Molas)", "Suspensão", true);
        PecaFusca suspensaoTraseira = new PecaFusca("Barras de Torção / Facão", "Suspensão", true);
        PecaFusca amortecedores = new PecaFusca("4 Amortecedores Hidráulicos", "Suspensão", true);
        PecaFusca cilindroMestre = new PecaFusca("Cilindro Mestre de Freio Duplo", "Freios", true);
        PecaFusca flexiveisFreio = new PecaFusca("Flexíveis e Canos de Freio", "Freios", true);
        PecaFusca tamboresLonas = new PecaFusca("Lonas e Tambores nas 4 Rodas", "Freios", true);
        PecaFusca freioMao = new PecaFusca("Alavanca e Cabos de Freio de Mão", "Freios", true);
        PecaFusca rodasPneus = new PecaFusca("4 Rodas aro 14 e Pneus", "Rodagem", true);

        // ==========================================
        // 2. ADICIONANDO TODAS AO GRAFO
        // ==========================================
        PecaFusca[] pecasTotal = {
            bateria, chaveIgnicao, caixaFusiveis, motorArranque, bobina, platinado,
            distribuidor, cabosVelas, velas, alternador, farois, limpador, buzina,
            tanque, filtroGasolina, bombaGasolina, carburador, filtroAr, blocoMotor,
            pistoesCilindros, cabecotes, bombaOleo, radiadorOleo, correiaVentoinha,
            ventoinha, escapamento, caboEmbreagem, embreagem, cambio, semieixos,
            caixaDirecao, pivosDirecao, suspensaoDianteira, suspensaoTraseira,
            amortecedores, cilindroMestre, flexiveisFreio, tamboresLonas, freioMao, rodasPneus
        };

        for (PecaFusca p : pecasTotal) {
            fusca.adicionarPeca(p);
        }

        // ==========================================
        // 3. CONECTANDO AS ARESTAS DO GRAFO (LÓGICA)
        // ==========================================
        
        // Ramificações elétricas primárias a partir da Bateria
        fusca.conectar(bateria, chaveIgnicao);
        fusca.conectar(bateria, caixaFusiveis);
        fusca.conectar(caixaFusiveis, farois);
        fusca.conectar(caixaFusiveis, limpador);
        fusca.conectar(caixaFusiveis, buzina);

        // Circuito de Ignição e Partida
        fusca.conectar(chaveIgnicao, motorArranque);
        fusca.conectar(chaveIgnicao, bobina);
        fusca.conectar(bobina, platinado);
        fusca.conectar(platinado, distribuidor);
        fusca.conectar(distribuidor, cabosVelas);
        fusca.conectar(cabosVelas, velas);

        // Alimentação de Combustível
        fusca.conectar(chaveIgnicao, tanque);
        fusca.conectar(tanque, filtroGasolina);
        fusca.conectar(filtroGasolina, bombaGasolina);
        fusca.conectar(bombaGasolina, carburador);
        fusca.conectar(carburador, filtroAr);

        // Montagem e Funcionamento do Bloco do Motor Boxer
        fusca.conectar(motorArranque, blocoMotor);
        fusca.conectar(velas, blocoMotor);
        fusca.conectar(carburador, blocoMotor);
        fusca.conectar(blocoMotor, pistoesCilindros);
        fusca.conectar(pistoesCilindros, cabecotes);
        
        // Lubrificação e Arrefecimento do Motor
        fusca.conectar(blocoMotor, bombaOleo);
        fusca.conectar(blocoMotor, radiadorOleo);
        fusca.conectar(blocoMotor, correiaVentoinha);
        fusca.conectar(correiaVentoinha, ventoinha);
        fusca.conectar(correiaVentoinha, alternador);
        fusca.conectar(blocoMotor, escapamento);

        // Transmissão de Força
        fusca.conectar(blocoMotor, caboEmbreagem);
        fusca.conectar(caboEmbreagem, embreagem);
        fusca.conectar(embreagem, cambio);
        fusca.conectar(cambio, semieixos);
        fusca.conectar(semieixos, rodasPneus);

        // Segurança, Direção, Suspensão e Freios
        fusca.conectar(chaveIgnicao, caixaDirecao);
        fusca.conectar(caixaDirecao, pivosDirecao);
        fusca.conectar(pivosDirecao, suspensaoDianteira);
        fusca.conectar(suspensaoDianteira, amortecedores);
        fusca.conectar(amortecedores, suspensaoTraseira);
        
        fusca.conectar(chaveIgnicao, cilindroMestre);
        fusca.conectar(cilindroMestre, flexiveisFreio);
        fusca.conectar(flexiveisFreio, tamboresLonas);
        fusca.conectar(freioMao, tamboresLonas);
        fusca.conectar(tamboresLonas, rodasPneus);
        fusca.conectar(suspensaoTraseira, rodasPneus);

        // ==========================================
        // 4. EXECUTANDO A VERIFICAÇÃO DO GRAFO
        // ==========================================
        fusca.verificarSistema(bateria);
    }
}