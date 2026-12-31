//! Shows the dialog for choosing files and prints how many of the chosen files
//! can be imported.

use std::{env, error::Error, fs, sync::Arc};

use avandar_query::{Broker, HelperProgram, Importer};

fn main() -> Result<(), Box<dyn Error>> {
    // Choosing starts no helper, so any program can take its place.
    let helper = HelperProgram::new(env::current_exe()?)?;
    let scratch = env::temp_dir().join(format!("avandar-choose-{}", std::process::id()));
    let importer = Importer::new(Arc::new(Broker::new(helper, &scratch)?));

    let files = importer.choose();

    fs::remove_dir(&scratch)?;
    println!("{}", files?.len());
    Ok(())
}
