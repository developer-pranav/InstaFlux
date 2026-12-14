use super::{err, Result};
use argon2::{password_hash::SaltString, Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use serde_json::Value;
use std::{fs, io::Write, path::Path};

pub fn write(path: &Path, data: &[u8]) -> Result<()> {
    let parent = path.parent().ok_or("Missing directory")?;
    fs::create_dir_all(parent).map_err(err)?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(err)?;
    file.write_all(data).map_err(err)?;
    file.as_file().sync_all().map_err(err)?;
    file.persist(path).map_err(err)?;
    Ok(())
}
pub fn verify(path: &Path, value: &Value) -> Result<()> {
    let hash = fs::read_to_string(path).map_err(err)?;
    Argon2::default()
        .verify_password(
            value.as_str().unwrap_or_default().as_bytes(),
            &PasswordHash::new(&hash).map_err(err)?,
        )
        .map_err(|_| "Incorrect PIN".into())
}
pub fn set_pin(path: &Path, value: &Value) -> Result<()> {
    let pin = value.as_str().ok_or("Missing PIN")?;
    if pin.is_empty() {
        return fs::remove_file(path).map_err(err);
    }
    if !(6..=32).contains(&pin.len()) || !pin.bytes().all(|b| b.is_ascii_digit()) {
        return Err("Choose 6 to 32 digits".into());
    }
    let salt = SaltString::generate(&mut rand_core::OsRng);
    let hash = Argon2::default()
        .hash_password(pin.as_bytes(), &salt)
        .map_err(err)?;
    write(path, hash.to_string().as_bytes())
}
#[test]
fn pin_round_trip() {
    let d = tempfile::tempdir().unwrap();
    let p = d.path().join("pin");
    set_pin(&p, &Value::from("012345")).unwrap();
    assert!(verify(&p, &Value::from("012346")).is_err());
    verify(&p, &Value::from("012345")).unwrap();
    assert!(!fs::read_to_string(p).unwrap().contains("012345"));
}
