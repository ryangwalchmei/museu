import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function CategoryGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="categories" />
      </span>
      <h2>Uma linguagem comum para o acervo.</h2>
      <p>
        Categorias ajudam a equipe a classificar as peças com consistência,
        independentemente da coleção.
      </p>
      <ol>
        <li>
          <strong>Identifique com clareza</strong>
          <span>
            Escolha um código único e um nome reconhecível para a equipe.
          </span>
        </li>
        <li>
          <strong>Organize a hierarquia</strong>
          <span>
            Use uma categoria principal para temas amplos e subcategorias para
            classificações específicas.
          </span>
        </li>
        <li>
          <strong>Descreva os critérios</strong>
          <span>
            Registre o que pertence à categoria para orientar futuras
            classificações.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          Categorias inativas continuam disponíveis no painel, mas não podem ser
          selecionadas como superiores em novos vínculos.
        </p>
      </div>
    </aside>
  );
}
