import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
export default function MediaGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="media" />
      </span>
      <h2>Uma imagem, muitas memórias.</h2>
      <p>
        Fotografias, áudios e vídeos ajudam a preservar os detalhes e as vozes
        que dão vida ao acervo.
      </p>
      <ol>
        <li>
          <strong>Preserve o original</strong>
          <span>
            Envie um arquivo por vez, com até 50 MB. Prefira arquivos de boa
            qualidade.
          </span>
        </li>
        <li>
          <strong>Reconheça a autoria</strong>
          <span>
            Registre o agente criador, o crédito e as condições de uso
            disponíveis.
          </span>
        </li>
        <li>
          <strong>Publique com cuidado</strong>
          <span>
            Novas mídias são privadas. Permita a publicação quando os direitos
            de uso estiverem confirmados.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          A edição atualiza as informações da mídia. Para usar outro arquivo,
          envie uma nova mídia.
        </p>
      </div>
    </aside>
  );
}
