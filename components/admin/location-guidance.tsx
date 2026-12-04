import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function LocationGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="locations" />
      </span>
      <h2>Precisão para encontrar. Cuidado para preservar.</h2>
      <p>
        Uma estrutura de locais bem definida ajuda a equipe a identificar onde
        cada item pode ser guardado ou exposto.
      </p>
      <ol>
        <li>
          <strong>Identifique o espaço</strong>
          <span>
            Use um código único e um nome compatível com a sinalização do museu.
          </span>
        </li>
        <li>
          <strong>Organize do geral ao específico</strong>
          <span>
            Por exemplo: prédio, sala, armário e prateleira. Selecione o local
            superior para manter essa relação.
          </span>
        </li>
        <li>
          <strong>Oriente a equipe</strong>
          <span>
            Registre o endereço e as instruções de acesso necessárias para
            localizar o espaço.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          O cadastro descreve os espaços. A movimentação e a vinculação de itens
          serão gerenciadas nos recursos do acervo.
        </p>
      </div>
    </aside>
  );
}
