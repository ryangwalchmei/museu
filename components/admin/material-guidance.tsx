import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
export default function MaterialGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="materials" />
      </span>
      <h2>A matéria também conta histórias.</h2>
      <p>
        Um vocabulário consistente ajuda a equipe a descrever a composição das
        itens e pesquisar o acervo.
      </p>
      <ol>
        <li>
          <strong>Prefira nomes consistentes</strong>
          <span>
            Consulte os registros existentes antes de cadastrar um novo termo.
          </span>
        </li>
        <li>
          <strong>Descreva as características</strong>
          <span>
            Inclua informações que ajudem a distinguir o material de termos
            semelhantes.
          </span>
        </li>
        <li>
          <strong>Registre uma referência</strong>
          <span>
            Quando disponível, indique uma fonte ou vocabulário que sustente a
            identificação.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          Nomes de materiais excluídos permanecem reservados. Para suspender o
          uso de um termo sem removê-lo da consulta administrativa, marque-o
          como inativo.
        </p>
      </div>
    </aside>
  );
}
