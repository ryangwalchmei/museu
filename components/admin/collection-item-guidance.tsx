import styles from "styles/admin.module.css";

export default function CollectionItemGuidance() {
  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeading}>
        <h2>Sobre o cadastro</h2>
      </div>
      <div className={styles.formBody}>
        <p>
          Comece pelo título. O código de registro será gerado automaticamente.
          Os demais dados podem ser preenchidos depois.
        </p>
        <p>
          O código de registro é único e permanece reservado após a exclusão.
        </p>
        <p>
          Somente itens ativos e publicados aparecem na consulta pública. Notas
          internas ficam restritas à equipe.
        </p>
        <p>
          Um item só pode receber destaque quando publicado. A baixa formal será
          disponibilizada em outra etapa.
        </p>
      </div>
    </aside>
  );
}
