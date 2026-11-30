import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function CollectionGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="collections" />
      </span>
      <h2>Uma coleção com propósito.</h2>
      <p>
        Agrupe peças que compartilham uma história, uma origem ou uma relação
        temática.
      </p>
      <ol>
        <li>
          <strong>Dê um nome significativo</strong>
          <span>Prefira nomes que a equipe reconheça com facilidade.</span>
        </li>
        <li>
          <strong>Contextualize o conjunto</strong>
          <span>Descreva o tema e os critérios que aproximam suas peças.</span>
        </li>
        <li>
          <strong>Defina a situação</strong>
          <span>Coleções inativas continuam registradas para consulta.</span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          A situação ativa organiza o uso interno. Ela não representa publicação
          no catálogo.
        </p>
      </div>
    </aside>
  );
}
