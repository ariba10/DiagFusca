package back;

public class PecaFusca {
    String nome;
    String sistema;
    boolean funcionando;

    public PecaFusca(String nome, String sistema, boolean funcionando) {
        this.nome = nome;
        this.sistema = sistema;
        this.funcionando = funcionando;
    }

    @Override
    public String toString() {
        return "[" + sistema + "] " + nome;
    }
}