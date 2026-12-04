import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
export default function DocumentGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="documents" />
      </span>
      <h2>Registre a história do acervo.</h2>
      <p>
        Preserve os documentos que ajudam a compreender a origem e a trajetória
        das coleções.
      </p>
      <ol>
        <li>
          <strong>Identifique o documento</strong>
          <span>
            Use um título claro e registre o número de referência, quando
            houver.
          </span>
        </li>
        <li>
          <strong>Indique onde encontrá-lo</strong>
          <span>
            Envie um arquivo, informe um link externo ou registre a localização
            do original físico.
          </span>
        </li>
        <li>
          <strong>Defina o acesso</strong>
          <span>
            O padrão é interno. Classifique como público somente quando a
            consulta por leitores públicos estiver autorizada.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          Interno e restrito permanecem acessíveis à equipe com permissão de
          leitura de documentos. A edição não substitui arquivos.
        </p>
      </div>
    </aside>
  );
}
