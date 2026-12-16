import { AbstractObservable, Observable, Observation } from "@dao/common";

import { DatabaseDocument } from "./databaseDocument";
import { ReferenceHandle } from "../impl/referenceHandle";
import { DatabaseAccess } from "../impl/databaseAccess";
import { DatabaseType } from "../defs/databaseType";
import { DatabaseManager } from "./databaseManager";

export interface Database<DerivedDocument extends DatabaseDocument>  extends AbstractObservable {

    path() : string;

    /** Colon-separated path identifying this collection or collection group. */
    namespace() : string;

    uri() : string;

    newDocument( documentPath?: string ): DerivedDocument,

    documents(): Promise<Map<string,DerivedDocument>>,

    referenceHandles(): Promise<Map<string,ReferenceHandle<DerivedDocument>>>,

    document( documentPath: string ): Promise<DerivedDocument | undefined>, 

    databaseAccess() : DatabaseAccess;

    requireListAccess() : void;

    listableDocuments( documents: Map<string,DerivedDocument> ) : Map<string,DerivedDocument>;

    owner() : DatabaseDocument | undefined;

    collectionName() : string;

    queryDocumentName() : string | undefined;

    queryTemplatePath() : string | undefined;

    documentNames() : string[];

    notifyMonitors( observation : Observation, databaseDocuments : Map<string,DerivedDocument> ) : Promise<void>;

    defaultDocumentName() : string;

    readonly databaseManager : DatabaseManager;

    readonly databaseType : DatabaseType;

}