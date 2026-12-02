import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
export default function AgentGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="agents" />
      </span>
      <h2>Quem faz parte desta história?</h2>
      <p>
        Registre pessoas e entidades relacionadas à criação, à trajetória e à
        preservação do acervo.
      </p>
      <ol>
        <li>
          <strong>Uma identidade, várias formas do nome</strong>
          <span>
            Use o nome principal e registre pseudônimos, siglas e variantes como
            nomes alternativos.
          </span>
        </li>
        <li>
          <strong>Contextualize a trajetória</strong>
          <span>
            Inclua uma biografia ou histórico. Para datas incertas, use a
            descrição das datas.
          </span>
        </li>
        <li>
          <strong>Mantenha o contexto do vínculo</strong>
          <span>
            Um agente pode atuar como autor, doador ou proprietário. Esses
            papéis pertencem aos vínculos com o acervo.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          Agentes são registros do acervo. Este cadastro não cria uma conta de
          usuário nem concede acesso ao painel.
        </p>
      </div>
    </aside>
  );
}
